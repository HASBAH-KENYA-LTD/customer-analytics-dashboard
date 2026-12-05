"""
config.py — constants, colours, style dicts.
No local imports allowed here.
"""

# Filled in place by data.py from the data source ("January 2026" / "Jan 26")
MONTHS: list = []
MONTH_SHORT: list = []
TOTAL_COL   = "Grand Total"

CAT_COLORS = {"HFS": "#2980B9", "SUBD": "#E67E22"}
OVERLAP_COLORS = {
    "Both (Overlap)": "#8E44AD",
    "HFS Only":       "#2980B9",
    "SUBD Only":      "#E67E22",
    "No Customers":   "#D5D8DC",
}

# Qualitative palette for rep_category (populated after data load)
REP_CAT_PALETTE = [
    "#2980B9","#E74C3C","#27AE60","#F39C12","#8E44AD",
    "#16A085","#D35400","#2C3E50","#1ABC9C","#E91E63",
    "#607D8B","#795548","#FF5722","#9C27B0","#00BCD4",
    "#8BC34A","#FFC107","#FF9800","#3F51B5",
]
REP_CAT_COLORS: dict = {}   # filled by data.py after df is loaded

PRIMARY = "#1A3C6E"
BG      = "#F0F2F6"
CARD    = "#FFFFFF"
TEXT    = "#2C3E50"
MUTED   = "#7F8C8D"
BORDER  = "#DEE2E6"

CARD_S = {
    "background": "var(--card)", "borderRadius": "10px",
    "boxShadow": "0 1px 6px rgba(0,0,0,.09)", "padding": "14px",
}
LBL_S = {
    "fontSize": "10px", "fontWeight": "700", "color": "var(--muted)",
    "textTransform": "uppercase", "letterSpacing": "0.8px",
    "margin": "0 0 4px 0",
}
DROP_S = {"fontSize": "13px", "marginBottom": "10px"}

# Keyless map backgrounds only. Plotly's Stamen styles (Terrain, Toner) come from
# Stadia Maps, which refuses them from any domain but localhost without an API key.
MAP_STYLE_OPTS = [
    {"label": "Street Map",      "value": "open-street-map"},
    {"label": "Light (Carto)",   "value": "carto-positron"},
    {"label": "Dark (Carto)",    "value": "carto-darkmatter"},
    {"label": "Voyager (Carto)", "value": "carto-voyager"},
    {"label": "Satellite",       "value": "satellite"},
]
