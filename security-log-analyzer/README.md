# Security Log Analyzer

Python command-line utility that reviews normalized authentication logs and reports suspicious login patterns. No external dependencies.

```sh
python3 generate_sample.py
python3 analyzer.py sample/auth.csv --output sample/report.json
python3 -m unittest discover -s tests -v
```

Input: CSV with timezone-aware ISO 8601 `timestamp`, `source_ip`, `username`, and `outcome` (`success` or `failure`). Output: JSON with event counts, detection parameters, severity, source IP and affected users. Sliding five-minute windows identify repeated failures, password spray patterns, and a successful login following repeated failures; duplicate alerts are suppressed for the window. Thresholds are configurable. The sample is 1,000 deterministic synthetic events using documentation-only IP addresses. Alerts are indicators requiring investigation, not proof of compromise. Windows Event XML/syslog must be normalized before import; this is not a production SIEM.

## Detection rules

| Rule | Trigger |
| --- | --- |
| Repeated failures | Five failures from one source against one account within five minutes |
| Password spray | At least five failures spanning four different accounts from one source |
| Success after failures | A successful login following at least five failures against that account |

These are default values, not fixed limits. An example report is in `sample/report.json`. The test suite checks normal logins, repeated failures, spraying, success after failures, and input event counts.

## Development

Ongoing personal project. The sample logs are generated, not collected from a live system.
