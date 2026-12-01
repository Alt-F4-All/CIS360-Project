from pathlib import Path

import pandas as pd
import streamlit as st

DATA = Path(__file__).parent / "data"
STATS = {
    "QB": ["passing_yards", "passing_tds", "passing_interceptions"],
    "RB": ["rushing_yards", "rushing_tds", "carries", "receptions", "receiving_yards"],
    "WR": ["receiving_yards", "receiving_tds", "receptions", "targets"],
}


def label(column):
    return column.replace("_", " ").title().replace("Tds", "TDs")


@st.cache_data
def load_data():
    return pd.read_csv(DATA / "weekly.csv"), pd.read_csv(DATA / "forecasts.csv")


st.set_page_config(page_title="NFL Player Explorer", layout="wide")
weekly, forecasts = load_data()
st.title("NFL Player Explorer")
st.caption("2025 regular season · CIS360")
left, middle, right = st.columns([1, 2, 2])
position = left.selectbox("Position", list(STATS))
players = weekly[weekly.position == position].drop_duplicates("player_id").sort_values("player_display_name")
names = players.set_index("player_id").player_display_name.to_dict()
ids = list(names)
default = next((i for i, key in enumerate(ids) if names[key] == "Bo Nix"), 0)
player = middle.selectbox("Player", ids, index=default, format_func=names.get)
stat = right.selectbox("Statistic", STATS[position], format_func=label)
games = weekly[(weekly.player_id == player) & (weekly.position == position)].sort_values("week")
st.header(names[player])
st.caption(f"{position} · {' / '.join(games.team.dropna().unique())}")
a, b, c = st.columns(3)
a.metric("Recorded games", len(games))
total = games[stat].sum(min_count=1)
avg = games[stat].mean()
b.metric(label(stat), "—" if pd.isna(total) else f"{total:,.0f}")
c.metric("Per recorded game", "—" if pd.isna(avg) else f"{avg:.2f}")
history, predictions = st.tabs(["Weekly performance", "Forecast comparison"])
with history:
    st.line_chart(games, x="week", y=stat, x_label="NFL week", y_label=label(stat))
    with st.expander("Game log"):
        st.dataframe(games[["week", "team", stat]].rename(columns=label), hide_index=True)
with predictions:
    available = forecasts[(forecasts.player_id == player) & (forecasts.statistic == stat)]
    if available.empty:
        st.info(f"The Java comparison needs 17 distinct recorded games with this statistic. This player has {len(games)} recorded games.")
    else:
        actual = games.iloc[16][stat]
        week = int(games.iloc[16].week)
        st.subheader(f"Game 17 · Week {week}")
        st.write(f"Actual {label(stat).lower()}: **{actual:,.0f}**. Each Java method used the first 16 games. Smaller errors mean closer predictions for this game.")
        row = available.iloc[0].drop(["player_id", "statistic"]).astype(float)
        result = pd.DataFrame({"Forecast": row, "Absolute error": (row-actual).abs()}).sort_values("Absolute error")
        st.dataframe(result.rename_axis("Method").reset_index().style.format({"Forecast":"{:.2f}", "Absolute error":"{:.2f}"}), hide_index=True)
