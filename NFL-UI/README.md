# NFL Player Explorer
Open this folder in VS Code. On macOS, open Terminal > New Terminal and run:
```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m streamlit run app.py
```
Select a position, player, and statistic. Weekly performance shows the recorded games. Forecast comparison ranks seven Java forecasts by absolute error for game 17.

The included data is a snapshot of the CIS360 project's 2025 regular-season QB, RB, and WR records from java-backend/data/stats_player_week_2025.csv. Forecasts were calculated using the repository's Forecasting.java methods on the first 16 games in week order for eligible players. Updating the weekly data requires regenerating the forecast snapshot.

To share the app, add this folder to the team repository (e.g. dashboard/), then deploy dashboard/app.py on Streamlit Community Cloud.
