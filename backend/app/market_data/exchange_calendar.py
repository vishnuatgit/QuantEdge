"""Static Asia/Kolkata NSE/BSE cash-equity trading calendar & session gate (zero paid API)."""

from datetime import date, datetime, timedelta, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

try:
    IST = ZoneInfo("Asia/Kolkata")
except ZoneInfoNotFoundError:
    IST = timezone(timedelta(hours=5, minutes=30))

# Curated official NSE / BSE cash-equity trading holidays (Mon–Fri closures).
# Update annually from official NSE/BSE holiday circulars.
NSE_BSE_HOLIDAYS: dict[date, str] = {
    # 2025
    date(2025, 2, 26): "Mahashivratri",
    date(2025, 3, 14): "Holi",
    date(2025, 3, 31): "Id-Ul-Fitr (Ramzan Id)",
    date(2025, 4, 10): "Shri Mahavir Jayanti",
    date(2025, 4, 14): "Dr. Baba Saheb Ambedkar Jayanti",
    date(2025, 4, 18): "Good Friday",
    date(2025, 5, 1): "Maharashtra Day",
    date(2025, 8, 15): "Independence Day",
    date(2025, 8, 27): "Ganesh Chaturthi",
    date(2025, 10, 2): "Mahatma Gandhi Jayanti / Dussehra",
    date(2025, 10, 21): "Diwali Laxmi Pujan",
    date(2025, 10, 22): "Balipratipada",
    date(2025, 11, 5): "Prakash Gurpurb Sri Guru Nanak Dev",
    date(2025, 12, 25): "Christmas",
    # 2026
    date(2026, 1, 26): "Republic Day",
    date(2026, 2, 16): "Mahashivratri",
    date(2026, 3, 3): "Holi",
    date(2026, 3, 20): "Id-Ul-Fitr (Ramzan Id)",
    date(2026, 3, 31): "Shri Mahavir Jayanti",
    date(2026, 4, 3): "Good Friday",
    date(2026, 4, 14): "Dr. Baba Saheb Ambedkar Jayanti",
    date(2026, 5, 1): "Maharashtra Day",
    date(2026, 5, 27): "Bakri Id",
    date(2026, 8, 15): "Independence Day",
    date(2026, 9, 14): "Ganesh Chaturthi",
    date(2026, 10, 2): "Mahatma Gandhi Jayanti",
    date(2026, 10, 20): "Dussehra",
    date(2026, 11, 9): "Diwali Laxmi Pujan",
    date(2026, 11, 24): "Gurunanak Jayanti",
    date(2026, 12, 25): "Christmas",
    # 2027
    date(2027, 1, 26): "Republic Day",
    date(2027, 3, 6): "Mahashivratri",
    date(2027, 3, 10): "Id-Ul-Fitr (Ramzan Id)",
    date(2027, 3, 22): "Holi",
    date(2027, 3, 26): "Good Friday",
    date(2027, 4, 14): "Dr. Baba Saheb Ambedkar Jayanti",
    date(2027, 4, 19): "Shri Mahavir Jayanti",
    date(2027, 5, 1): "Maharashtra Day",
    date(2027, 5, 17): "Bakri Id",
    date(2027, 8, 15): "Independence Day",
    date(2027, 9, 3): "Ganesh Chaturthi",
    date(2027, 10, 2): "Mahatma Gandhi Jayanti",
    date(2027, 10, 11): "Dussehra",
    date(2027, 10, 29): "Diwali Laxmi Pujan",
    date(2027, 11, 15): "Gurunanak Jayanti",
    date(2027, 12, 25): "Christmas",
}


def get_holiday_name(d: date) -> str | None:
    """Return official NSE/BSE holiday name for a date, or None if not a listed holiday."""
    return NSE_BSE_HOLIDAYS.get(d)


def is_trading_day(d: date) -> bool:
    """Return True if the date is a Monday–Friday non-holiday trading day."""
    return d.weekday() < 5 and d not in NSE_BSE_HOLIDAYS


def next_trading_day(d: date) -> date:
    """Return the first NSE/BSE trading day strictly after `d`."""
    cur = d + timedelta(days=1)
    while not is_trading_day(cur):
        cur += timedelta(days=1)
    return cur


def previous_trading_day(d: date) -> date:
    """Return the most recent NSE/BSE trading day strictly before `d`."""
    cur = d - timedelta(days=1)
    while not is_trading_day(cur):
        cur -= timedelta(days=1)
    return cur


def list_holidays(year: int | None = None) -> list[dict]:
    """Return sorted holiday entries, optionally filtered to a single calendar year."""
    items = sorted(NSE_BSE_HOLIDAYS.items(), key=lambda pair: pair[0])
    if year is not None:
        items = [(d, name) for d, name in items if d.year == year]
    return [
        {
            "date": d.isoformat(),
            "name": name,
            "weekday": d.strftime("%A"),
        }
        for d, name in items
    ]


def get_indian_market_session(at: datetime | None = None) -> dict:
    """Compute IST NSE/BSE cash-equity session state including holiday calendar awareness."""
    if at is None:
        now_ist = datetime.now(IST)
    elif at.tzinfo is None:
        now_ist = at.replace(tzinfo=IST)
    else:
        now_ist = at.astimezone(IST)

    today = now_ist.date()
    holiday_name = get_holiday_name(today)
    weekday = now_ist.weekday()
    hhmm = now_ist.hour * 60 + now_ist.minute

    if weekday >= 5:
        status = "CLOSED_WEEKEND"
    elif holiday_name is not None:
        status = "CLOSED_HOLIDAY"
    elif 9 * 60 <= hhmm < 9 * 60 + 15:
        status = "PRE_OPEN"
    elif 9 * 60 + 15 <= hhmm <= 15 * 60 + 30:
        status = "OPEN"
    elif 15 * 60 + 30 < hhmm <= 16 * 60:
        status = "POST_CLOSE"
    else:
        status = "CLOSED"

    return {
        "timezone": "Asia/Kolkata",
        "timestamp_ist": now_ist.isoformat(),
        "trading_date": today.isoformat(),
        "is_trading_day": is_trading_day(today),
        "holiday_name": holiday_name,
        "nse_equity": status,
        "bse_equity": status,
        "is_session_open": status == "OPEN",
        "session_hours": "09:15–15:30 IST (Mon–Fri, excluding NSE/BSE holidays)",
        "next_trading_day": next_trading_day(today).isoformat(),
        "previous_trading_day": previous_trading_day(today).isoformat(),
    }


def assert_session_open(at: datetime | None = None) -> None:
    """Raise ValueError with a descriptive IST message when NSE/BSE cash session is closed."""
    session = get_indian_market_session(at=at)
    if session["is_session_open"]:
        return
    status = session["nse_equity"]
    holiday_suffix = f" ({session['holiday_name']})" if session["holiday_name"] else ""
    raise ValueError(
        f"NSE/BSE cash-equity market session is {status}{holiday_suffix} at {session['timestamp_ist']}. "
        f"Regular hours: {session['session_hours']}. Next trading day: {session['next_trading_day']}."
    )
