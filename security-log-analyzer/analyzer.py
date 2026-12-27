"""Read authentication logs and report suspicious login patterns."""

import argparse
import csv
import ipaddress
import json
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from pathlib import Path

REQUIRED_COLUMNS = {"timestamp", "source_ip", "username", "outcome"}


def load_events(path):
    events = []
    with open(path, newline="", encoding="utf-8") as file:
        reader = csv.DictReader(file)
        if not REQUIRED_COLUMNS <= set(reader.fieldnames or []):
            raise ValueError("CSV requires timestamp, source_ip, username, outcome")

        for line, row in enumerate(reader, start=2):
            try:
                timestamp = datetime.fromisoformat(row["timestamp"].replace("Z", "+00:00"))
                if timestamp.tzinfo is None:
                    raise ValueError("Timestamp must include timezone")
                ip = str(ipaddress.ip_address(row["source_ip"]))
                user = row["username"].strip()
                outcome = row["outcome"].strip().lower()
                if not user or outcome not in ("success", "failure"):
                    raise ValueError("Invalid username or outcome")
                events.append((timestamp.astimezone(timezone.utc), ip, user, outcome))
            except (ValueError, AttributeError, TypeError) as error:
                raise ValueError(f"Line {line}: {error}") from error
    return sorted(events)


def detect(events, minutes=5, threshold=5, spray_users=4):
    if min(minutes, threshold, spray_users) < 1:
        raise ValueError("Thresholds must be positive")

    failures_by_ip = defaultdict(deque)
    failures_by_account = defaultdict(deque)
    last_alert = {}
    alerts = []
    window = timedelta(minutes=minutes)

    def emit(rule, severity, timestamp, ip, users, count, key):
        # Suppress duplicate alerts for the same rule within the window.
        if key in last_alert and timestamp - last_alert[key] < window:
            return
        last_alert[key] = timestamp
        alerts.append({
            "rule": rule,
            "severity": severity,
            "timestamp": timestamp.isoformat(),
            "source_ip": ip,
            "accounts": sorted(users),
            "count": count,
        })

    for timestamp, ip, user, outcome in sorted(events):
        ip_failures = failures_by_ip[ip]
        account_failures = failures_by_account[(ip, user)]

        # Keep only failures in the current sliding window.
        for queue in (ip_failures, account_failures):
            while queue and timestamp - queue[0][0] > window:
                queue.popleft()

        if outcome == "failure":
            ip_failures.append((timestamp, user))
            account_failures.append((timestamp, user))
            users = {name for _, name in ip_failures}
            if len(account_failures) >= threshold:
                emit("repeated_failures", "medium", timestamp, ip, {user},
                     len(account_failures), ("repeat", ip, user))
            if len(ip_failures) >= threshold and len(users) >= spray_users:
                emit("password_spray_pattern", "high", timestamp, ip, users,
                     len(ip_failures), ("spray", ip))
        elif len(account_failures) >= threshold:
            emit("success_after_failures", "high", timestamp, ip, {user},
                 len(account_failures), ("success", ip, user))
            account_failures.clear()

    return alerts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("csv")
    parser.add_argument("--minutes", type=int, default=5)
    parser.add_argument("--threshold", type=int, default=5)
    parser.add_argument("--spray-users", type=int, default=4)
    parser.add_argument("--output", default="report.json")
    args = parser.parse_args()

    try:
        events = load_events(args.csv)
        alerts = detect(events, args.minutes, args.threshold, args.spray_users)
        report = {
            "events_reviewed": len(events),
            "alert_count": len(alerts),
            "parameters": {
                "minutes": args.minutes,
                "threshold": args.threshold,
                "spray_users": args.spray_users,
            },
            "alerts": alerts,
        }
        Path(args.output).write_text(json.dumps(report, indent=2) + "\n")
        print(f"{len(events)} events reviewed; {len(alerts)} alerts. Saved {args.output}")
    except (OSError, ValueError) as error:
        parser.exit(2, f"Error: {error}\n")


if __name__ == "__main__":
    main()
