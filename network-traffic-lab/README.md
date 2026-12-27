# Network Traffic Analysis Lab

An offline, reproducible network analysis exercise. A Python generator creates 1,000 synthetic Ethernet/IPv4 packets representing 100 DNS query/response pairs and 100 TCP/HTTP sessions. A second script parses classic PCAP files and reports traffic totals, TCP handshake flags, HTTP messages, and directional endpoints. All addresses use documentation-only IP ranges. No live traffic is collected or transmitted by the generator.

```sh
python3 capture.py
python3 analyze.py sample/training.pcap --output sample/report.json
python3 -m unittest discover -s tests -v
```

## Wireshark walkthrough

Open `sample/training.pcap` in Wireshark. Try display filters `dns`, `tcp.flags.syn == 1`, `http`, and `ip.addr == 192.0.2.10`. Follow a TCP stream to see the plaintext demo HTTP request and response. Statistics > Protocol Hierarchy and Conversations can be compared with the generated report. DNS is inferred by UDP port in the script, not decoded as DNS; Wireshark provides deeper protocol interpretation. Expected: 800 TCP, 200 UDP, 100 SYN and 100 SYN-ACK packets, 200 HTTP messages.

## Optional authorized local exercise (not performed here)

Start a test service on your own machine with `python3 -m http.server 8080 --bind 127.0.0.1`. In another terminal run `nmap -sT -sV -p 8080 127.0.0.1` if Nmap is installed. Observe the loopback interface in Wireshark and visit http://127.0.0.1:8080. Stop the server when finished. Do not scan networks without permission. Record your actual observed results separately. The included PCAP is generated, not a claim of captured live traffic. The parser supports Ethernet IPv4 TCP/UDP only, not loopback PCAP, VLAN, IPv6 or PCAPNG.

## Findings from the generated data

The trace shows DNS resolution before a TCP handshake, then an HTTP exchange and connection teardown. HTTP payloads are readable because this is deliberately unencrypted training data. The data illustrates protocol behavior and why TLS matters; it is not evidence of an actual security incident.

## Code

- `capture.py` builds the synthetic Ethernet packets and writes the PCAP.
- `analyze.py` reads packet headers, checks IPv4 lengths, and summarizes protocols and indicators.
- `tests/test_capture.py` checks expected packet counts, malformed captures, checksums, and IPv4 padding/length handling.

Ongoing personal lab project; test findings apply to the included generated capture.
