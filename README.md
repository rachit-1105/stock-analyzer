# Stock Analyzer

Stock Analyzer is a Flask web application for exploring historical stock prices and comparing practical algorithmic strategies. Enter a ticker symbol to fetch daily market data, view an interactive price chart, evaluate trading strategies, and inspect a 30-day statistical forecast.

> **Disclaimer:** Forecasts are for educational purposes only and are not financial advice. Past performance does not guarantee future results.

## Features

- Historical daily price data from Alpha Vantage
- Daily result caching to reduce repeated API requests
- Interactive Chart.js price and forecast visualizations
- Dynamic programming analysis for the best single buy/sell trade
- Greedy analysis for cumulative gains across positive price movements
- Divide-and-conquer merge sort for price-range analysis
- 30-day forecast combining linear regression and a 14-day exponential moving average
- Bullish, bearish, or neutral outlook signal
- Confidence bands and volatility indicators
- INR support for `.NSE` and `.BSE` ticker symbols
- Sample fallback data when an API key is unavailable or the API limit is reached

## Tech stack

- Python 3
- Flask
- Requests
- C
- Chart.js
- Alpha Vantage API

## Requirements

- Python 3.9+
- GCC on the host machine so the C algorithms can be compiled at startup
- An Alpha Vantage API key for live market data

Install the Python dependencies:

```powershell
python -m pip install flask requests
```

## Configuration

Copy the example environment file and add your API key:

```powershell
Copy-Item .env.example .env
```

Set the variable in your shell or load it with your preferred environment-file tool:

```powershell
$env:ALPHA_VANTAGE_API_KEY = "your-api-key"
```

Never commit `.env` or API keys to source control.

## Run locally

From the repository root:

```powershell
python app.py
```

Open <http://127.0.0.1:5003/> and search for a symbol such as `IBM`, `AAPL`, `RELIANCE.BSE`, or `TCS.NSE`.

The application compiles `algorithms/main.c` into a platform-specific executable when GCC is available. Generated binaries and the daily `cache.json` file are ignored by Git.

## Deploy on Render

This repository includes `render.yaml` for deployment on Render. Create a new Render Blueprint from the repository, then set `ALPHA_VANTAGE_API_KEY` in the service environment variables. Render installs the Python dependencies, compiles the C algorithm helper with GCC, and starts the app with Gunicorn.

The free Render service may spin down when idle, and its local filesystem is ephemeral, so the daily cache is only a best-effort optimization.

## Algorithm overview

### Dynamic programming

Scans the price series once while tracking the lowest price seen so far. This identifies the most profitable single buy/sell pair in `O(n)` time.

### Greedy strategy

Adds every positive day-to-day gain to model a strategy that captures all short-term upward movements. This also runs in `O(n)` time.

### Divide and conquer

Uses merge sort to identify the lowest and highest prices while retaining the original series for charting. Sorting runs in `O(n log n)` time.

### Forecast model

The forecast blends a linear-regression trend with a 14-day exponential moving average. Daily volatility expands the forecast band as the horizon increases.

## Project structure

```text
├── app.py                  # Flask routes, data fetching, and forecasting
├── algorithms/
│   └── main.c              # C implementations of the DAA algorithms
├── static/
│   └── script.js           # Search, charts, and result rendering
├── templates/
│   └── index.html          # Single-page interface
├── .env.example            # Environment variable template
└── requirements.txt        # Python dependencies
```
