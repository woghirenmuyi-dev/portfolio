import unittest,tempfile
from pathlib import Path
from capture import generate,checksum
from analyze import analyze, ipv4_datagram
class TestCapture(unittest.TestCase):
    def test_counts(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'test.pcap';generate(p);r=analyze(p);self.assertEqual(r['packets'],1000);self.assertEqual(r['transport'],{'UDP':200,'TCP':800});self.assertEqual(r['application_indicators'],{'DNS-port packets':200,'HTTP messages':200});self.assertEqual(r['handshake_flags'],{'SYN':100,'SYN-ACK':100})
    def test_bad_capture(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'bad';p.write_bytes(b'bad');self.assertRaises(ValueError,analyze,p)
    def test_checksum(self):self.assertEqual(checksum(b'\xff\xff'),0)

    def test_ipv4_padding_is_ignored(self):
        ethernet = bytes(12) + b'\x08\x00'
        ip = bytearray(20)
        ip[0] = 0x45
        ip[2:4] = (20).to_bytes(2, 'big')
        parsed, size = ipv4_datagram(ethernet + ip + bytes(20))
        self.assertEqual(len(parsed), 20)
        self.assertEqual(size, 20)

    def test_invalid_ipv4_length(self):
        ethernet = bytes(12) + b'\x08\x00'
        ip = bytearray(20)
        ip[0] = 0x45
        ip[2:4] = (100).to_bytes(2, 'big')
        self.assertIsNone(ipv4_datagram(ethernet + ip))
