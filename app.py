import os, subprocess, json, requests, math, shutil
from flask import Flask, jsonify, render_template, request
from datetime import datetime

app = Flask(__name__)

API_KEY    = os.environ.get("ALPHA_VANTAGE_API_KEY", "")
CACHE_FILE = "cache.json"
C_BINARY   = os.path.join("algorithms", "main.exe" if os.name == "nt" else "main")

# Compile the algorithm helper when GCC is available. The repository does not
# depend on a pre-built platform-specific binary.
if shutil.which("gcc"):
    subprocess.run(
        ["gcc", "-O2", "-o", C_BINARY, "algorithms/main.c"],
        check=True,
    )

# ── simple file cache ─────────────────────────────────────────────
def load_cache():
    if os.path.exists(CACHE_FILE):
        with open(CACHE_FILE) as f:
            return json.load(f)
    return {}

def save_cache(data):
    with open(CACHE_FILE, "w") as f:
        json.dump(data, f)

# ── fetch prices from Alpha Vantage ──────────────────────────────
def fetch_prices(symbol):
    cache = load_cache()
    today = datetime.now().strftime("%Y-%m-%d")
    key   = f"{symbol}_{today}"

    if key in cache:
        print(f"[CACHE] Using cached data for {symbol}")
        return cache[key]

    if not API_KEY:
        print("[WARN] ALPHA_VANTAGE_API_KEY is not set — using sample data")
        return [100.0, 92.0, 110.0, 85.0, 120.0, 78.0, 130.0, 95.0, 115.0, 88.0,
                125.0, 105.0, 140.0, 98.0, 135.0, 112.0, 145.0, 102.0, 138.0, 118.0,
                150.0, 108.0, 142.0, 122.0, 155.0, 115.0, 148.0, 125.0, 160.0, 130.0]

    url = (
        f"https://www.alphavantage.co/query"
        f"?function=TIME_SERIES_DAILY"
        f"&symbol={symbol}"
        f"&outputsize=compact"
        f"&apikey={API_KEY}"
    )
    print(f"[API] Fetching {symbol} from Alpha Vantage...")
    resp = requests.get(url, timeout=10)
    data = resp.json()

    if "Time Series (Daily)" not in data:
        print("[WARN] API limit hit or bad symbol — using sample data")
        return [100.0, 92.0, 110.0, 85.0, 120.0, 78.0, 130.0, 95.0, 115.0, 88.0,
                125.0, 105.0, 140.0, 98.0, 135.0, 112.0, 145.0, 102.0, 138.0, 118.0,
                150.0, 108.0, 142.0, 122.0, 155.0, 115.0, 148.0, 125.0, 160.0, 130.0]

    ts      = data["Time Series (Daily)"]
    dates   = sorted(ts.keys())[-30:]
    prices  = [float(ts[d]["4. close"]) for d in dates]

    cache[key] = prices
    save_cache(cache)
    return prices

# ── call C binary with prices ─────────────────────────────────────
def run_c_algorithms(prices):
    if not os.path.exists(C_BINARY):
        raise RuntimeError("GCC is required to compile algorithms/main.c before starting the app")
    int_prices = [int(p) for p in prices]
    args = [C_BINARY] + [str(p) for p in int_prices]
    result = subprocess.run(args, capture_output=True, text=True)
    if result.returncode != 0:
        raise Exception(f"C error: {result.stderr}")
    return json.loads(result.stdout)

# ── prediction model (pure Python, no external ML libs) ──────────
def predict_prices(prices, horizon_days):
    n = len(prices)
    if n < 5:
        return {"error": "Not enough data to predict"}

    # Linear Regression
    x_vals = list(range(n))
    x_mean = sum(x_vals) / n
    y_mean = sum(prices) / n
    num    = sum((x_vals[i] - x_mean) * (prices[i] - y_mean) for i in range(n))
    denom  = sum((x_vals[i] - x_mean) ** 2 for i in range(n))
    slope     = num / denom if denom != 0 else 0
    intercept = y_mean - slope * x_mean

    # EMA (14-day)
    span  = min(14, n)
    alpha = 2.0 / (span + 1)
    ema   = prices[0]
    for p in prices[1:]:
        ema = alpha * p + (1 - alpha) * ema

    # Daily volatility
    pct_changes = [(prices[i] - prices[i-1]) / prices[i-1] for i in range(1, n)]
    mean_chg    = sum(pct_changes) / len(pct_changes)
    variance    = sum((c - mean_chg) ** 2 for c in pct_changes) / len(pct_changes)
    daily_vol   = math.sqrt(variance)

    last_price = prices[-1]
    predictions = []
    for step in range(1, horizon_days + 1):
        lr_price = intercept + slope * (n - 1 + step)
        ema_proj = ema * ((1 + mean_chg) ** step)
        blended  = 0.6 * lr_price + 0.4 * ema_proj
        band     = blended * daily_vol * math.sqrt(step)
        predictions.append({
            "day":   step,
            "price": round(blended, 2),
            "low":   round(max(blended - band, blended * 0.85), 2),
            "high":  round(blended + band, 2),
        })

    total_change_pct = ((predictions[-1]["price"] - last_price) / last_price) * 100
    if total_change_pct > 2:
        signal = "BULLISH"
    elif total_change_pct < -2:
        signal = "BEARISH"
    else:
        signal = "NEUTRAL"

    return {
        "lastPrice":       round(last_price, 2),
        "slope":           round(slope, 4),
        "dailyVolatility": round(daily_vol * 100, 2),
        "signal":          signal,
        "changePercent":   round(total_change_pct, 2),
        "predictions":     predictions,
        "week1":           predictions[6]  if len(predictions) >= 7  else predictions[-1],
        "week2":           predictions[13] if len(predictions) >= 14 else predictions[-1],
        "month1":          predictions[29] if len(predictions) >= 30 else predictions[-1],
    }

# ── routes ────────────────────────────────────────────────────────
@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/stock")
def get_stock():
    symbol = request.args.get("symbol", "").upper().strip()
    if not symbol:
        return jsonify({"error": "no symbol provided"}), 400

    try:
        prices = fetch_prices(symbol)
        result = run_c_algorithms(prices)
        result["symbol"]  = symbol
        result["days"]    = len(prices)
        result["prices"]  = prices          # float prices for prediction accuracy

        pred = predict_prices(prices, 30)
        result["prediction"] = pred

        print(f"[RESULT] {symbol}: trend={result.get('trend')}, signal={pred['signal']}")
        return jsonify(result)
    except Exception as e:
        return jsonify({"error": str(e)}), 500

if __name__ == "__main__":
    app.run(
        debug=os.environ.get("FLASK_DEBUG", "").lower() == "true",
        host="0.0.0.0",
        port=int(os.environ.get("PORT", "5003")),
    )
