/*
 * coldwatch.ino — ESP32 firmware. Same three-test anomaly logic as build/anomaly.js, in C,
 * so the case study's "runs identically on-device" claim is a real artifact, not a slide.
 *
 * Hardware (see ../../README.md §Dependency table):
 *   - ESP32 dev board (~$6)
 *   - DS18B20 waterproof temp probe (~$3) on OneWire, 4.7kΩ pull-up — rated to -55°C (freezer-safe)
 *   - Piezo buzzer -> BUZZER_PIN, LED -> LED_PIN (local alert, fires with WiFi fully disconnected)
 *   - USB power-bank or battery backup on the node itself (see README §Risks — the fridge's own
 *     outlet failing must not also kill the thing watching for it)
 *
 * Libraries: OneWire, DallasTemperature (both free, standard ESP32/Arduino libraries).
 *
 * Design note: this file intentionally duplicates anomaly.js's decision logic rather than
 * sharing code across languages — the point of the case study is that the SAME rules run in two
 * independently-readable implementations (JS for the browser demo, C for the real MCU), so a
 * reviewer can convince themselves neither is faking the other.
 */

#include <OneWire.h>
#include <DallasTemperature.h>
#include <WiFi.h>
#include <HTTPClient.h>

#define ONE_WIRE_PIN   4
#define BUZZER_PIN     16
#define LED_PIN        17

OneWire oneWire(ONE_WIRE_PIN);
DallasTemperature sensors(&oneWire);

// ---- Config (mirrors anomaly.js DEFAULT_CONFIG.fridge — swap for .freezer as needed) ----
const float SAFE_MIN = 1.0f;
const float SAFE_MAX = 4.0f;
const unsigned long SAMPLE_MS = 30UL * 1000;
const unsigned long TREND_WINDOW_MS = 20UL * 60 * 1000;
const float TREND_RATE_THRESH_C_PER_MIN = 0.08f;
const unsigned long PROJECTION_HORIZON_MS = 90UL * 60 * 1000;
const unsigned long DOOR_OPEN_GRACE_MS = 180UL * 1000;

// ---- Rolling state ----
#define MAX_HISTORY 64
struct Sample { unsigned long ts; float tempC; };
Sample history[MAX_HISTORY];
int historyLen = 0;

bool inExcursion = false;
unsigned long excursionStartTs = 0;
bool criticalLatched = false;

// ---- Best-effort transport: buffer readings, publish only when WiFi is up. NEVER gates the
//      local alarm below — that is the offline-safe guarantee. ----
#define BUFFER_SIZE 256
struct BufferedReading { unsigned long ts; float tempC; };
BufferedReading txBuffer[BUFFER_SIZE];
int txHead = 0, txTail = 0;

void bufferPush(unsigned long ts, float tempC) {
  txBuffer[txHead] = { ts, tempC };
  txHead = (txHead + 1) % BUFFER_SIZE;
  if (txHead == txTail) txTail = (txTail + 1) % BUFFER_SIZE; // drop oldest on overflow
}

void tryFlushBuffer() {
  if (WiFi.status() != WL_CONNECTED) return; // best-effort — never blocks the alarm path
  while (txTail != txHead) {
    BufferedReading r = txBuffer[txTail];
    // POST to the collector (or ntfy.sh for alert-only push — see README §Deployment).
    // HTTPClient http; http.begin("http://collector.local/reading"); ... http.end();
    txTail = (txTail + 1) % BUFFER_SIZE;
  }
}

// ---- History (in-band only — see anomaly.js comment: excursions must not bias the trend) ----
void historyPush(unsigned long ts, float tempC) {
  if (historyLen == MAX_HISTORY) {
    memmove(history, history + 1, sizeof(Sample) * (MAX_HISTORY - 1));
    historyLen--;
  }
  history[historyLen++] = { ts, tempC };
}
void historyPrune(unsigned long nowTs) {
  unsigned long cutoff = nowTs > TREND_WINDOW_MS ? nowTs - TREND_WINDOW_MS : 0;
  int drop = 0;
  while (drop < historyLen && history[drop].ts < cutoff) drop++;
  if (drop > 0) {
    memmove(history, history + drop, sizeof(Sample) * (historyLen - drop));
    historyLen -= drop;
  }
}
// Least-squares slope, °C/min.
float trendCPerMin() {
  if (historyLen < 6) return 0;
  unsigned long span = history[historyLen - 1].ts - history[0].ts;
  if (span < TREND_WINDOW_MS / 2) return 0; // not enough steady-state history yet
  float t0 = history[0].ts;
  float sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
  for (int i = 0; i < historyLen; i++) {
    float x = (history[i].ts - t0) / 60000.0f; // minutes
    float y = history[i].tempC;
    sumX += x; sumY += y; sumXY += x * y; sumXX += x * x;
  }
  float n = historyLen;
  float denom = (n * sumXX - sumX * sumX);
  if (denom == 0) return 0;
  return (n * sumXY - sumX * sumY) / denom;
}

void localAlert(bool critical) {
  // Fires unconditionally — no WiFi check anywhere in this function. This IS the offline-safe
  // acceptance criterion.
  digitalWrite(LED_PIN, HIGH);
  tone(BUZZER_PIN, critical ? 2000 : 1200, 400);
}

void evaluateReading(unsigned long ts, float tempC) {
  bool outOfBand = (tempC < SAFE_MIN) || (tempC > SAFE_MAX);

  if (!outOfBand) { historyPush(ts, tempC); historyPrune(ts); }

  if (outOfBand) {
    if (!inExcursion) { inExcursion = true; excursionStartTs = ts; }
  } else {
    inExcursion = false;
    criticalLatched = false;
  }

  if (outOfBand && inExcursion) {
    unsigned long durationMs = ts - excursionStartTs;
    if (durationMs >= DOOR_OPEN_GRACE_MS) {
      if (!criticalLatched) {
        criticalLatched = true;
        localAlert(true); // CRITICAL — threshold, sustained past the door-open grace window
      }
    }
    // else: still inside grace — could be a door-open, wait and see, no alert yet.
    return;
  }

  // Predictive drift — only once back in-band, with enough steady-state history.
  float rate = trendCPerMin();
  bool warmingTowardMax = rate > 0 && tempC < SAFE_MAX;
  bool coolingTowardMin = rate < 0 && tempC > SAFE_MIN;
  if ((warmingTowardMax || coolingTowardMin) && fabs(rate) >= TREND_RATE_THRESH_C_PER_MIN) {
    float distance = warmingTowardMax ? (SAFE_MAX - tempC) : (tempC - SAFE_MIN);
    float minutesToBreach = distance / fabs(rate);
    if (minutesToBreach <= (PROJECTION_HORIZON_MS / 60000.0f)) {
      localAlert(false); // WARNING — predicted drift, before any threshold breach
    }
  }
}

unsigned long lastSampleMs = 0;

void setup() {
  Serial.begin(115200);
  pinMode(BUZZER_PIN, OUTPUT);
  pinMode(LED_PIN, OUTPUT);
  sensors.begin();
  // WiFi.begin(ssid, password); — best-effort; loop() never waits on this.
}

void loop() {
  unsigned long now = millis();
  if (now - lastSampleMs >= SAMPLE_MS) {
    lastSampleMs = now;
    sensors.requestTemperatures();
    float tempC = sensors.getTempCByIndex(0);
    if (tempC != DEVICE_DISCONNECTED_C) {
      evaluateReading(now, tempC);
      bufferPush(now, tempC);
    }
  }
  tryFlushBuffer(); // best-effort, non-blocking; alarm path above never depends on this
}
