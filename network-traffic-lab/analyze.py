"""Read a classic Ethernet PCAP and summarize IPv4 TCP/UDP traffic."""

import argparse
import json
import socket
import struct
from collections import Counter
from pathlib import Path

PCAP_ORDERS = {b"\xd4\xc3\xb2\xa1": "<", b"\xa1\xb2\xc3\xd4": ">"}
ETHERNET_HEADER = 14
MIN_IPV4_HEADER = 20
TCP = 6
UDP = 17


def read_packets(file):
    header = file.read(24)
    if len(header) != 24 or header[:4] not in PCAP_ORDERS:
        raise ValueError("Expected classic microsecond PCAP")
    order = PCAP_ORDERS[header[:4]]
    if struct.unpack(order + "I", header[20:24])[0] != 1:
        raise ValueError("Only Ethernet captures supported")

    while True:
        header = file.read(16)
        if not header:
            return
        if len(header) != 16:
            raise ValueError("Truncated packet header")
        _, _, size, _ = struct.unpack(order + "IIII", header)
        if size > 65535:
            raise ValueError("Unsupported packet size")
        packet = file.read(size)
        if len(packet) != size:
            raise ValueError("Truncated packet")
        yield packet


def ipv4_datagram(packet):
    if len(packet) < ETHERNET_HEADER + MIN_IPV4_HEADER or packet[12:14] != b"\x08\x00":
        return None
    ip = packet[ETHERNET_HEADER:]
    header_size = (ip[0] & 15) * 4
    fragmented = struct.unpack("!H", ip[6:8])[0] & 0x3FFF
    if ip[0] >> 4 != 4 or header_size < MIN_IPV4_HEADER or len(ip) < header_size or fragmented:
        return None

    # Ignore Ethernet padding; do not read past the IPv4 total length.
    total_length = struct.unpack("!H", ip[2:4])[0]
    if total_length < header_size or total_length > len(ip):
        return None
    return ip[:total_length], header_size


def analyze(path):
    total = 0
    protocols, pairs, apps, flags = Counter(), Counter(), Counter(), Counter()

    with open(path, "rb") as file:
        for packet in read_packets(file):
            total += 1
            datagram = ipv4_datagram(packet)
            if datagram is None:
                protocols["other"] += 1
                continue
            ip, header_size = datagram
            source = socket.inet_ntoa(ip[12:16])
            destination = socket.inet_ntoa(ip[16:20])
            pairs[(source, destination)] += 1
            transport = ip[header_size:]
            protocol = ip[9]
            name = {TCP: "TCP", UDP: "UDP"}.get(protocol, "other IPv4")
            protocols[name] += 1
            if protocol not in (TCP, UDP) or len(transport) < 8:
                continue

            source_port, destination_port = struct.unpack("!HH", transport[:4])
            if protocol == UDP and 53 in (source_port, destination_port):
                apps["DNS-port packets"] += 1
            if protocol == TCP and len(transport) >= 20:
                offset = (transport[12] >> 4) * 4
                if offset < 20 or offset > len(transport):
                    continue
                if transport[13] & 2:
                    flags["SYN-ACK" if transport[13] & 16 else "SYN"] += 1
                if transport[offset:].startswith((b"GET ", b"POST ", b"HTTP/")):
                    apps["HTTP messages"] += 1

    return {
        "packets": total,
        "transport": dict(protocols),
        "application_indicators": dict(apps),
        "handshake_flags": dict(flags),
        "top_directional_pairs": [
            {"source": source, "destination": destination, "packets": count}
            for (source, destination), count in pairs.most_common(10)
        ],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pcap")
    parser.add_argument("--output", default="report.json")
    args = parser.parse_args()
    try:
        report = analyze(args.pcap)
        Path(args.output).write_text(json.dumps(report, indent=2) + "\n")
        print(json.dumps(report, indent=2))
    except (OSError, ValueError) as error:
        parser.exit(2, f"Error: {error}\n")


if __name__ == "__main__":
    main()
