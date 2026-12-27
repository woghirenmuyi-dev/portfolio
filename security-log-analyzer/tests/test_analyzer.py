import unittest
from datetime import datetime,timedelta,timezone
from analyzer import detect,load_events
from pathlib import Path
T=datetime(2026,1,1,tzinfo=timezone.utc)
def ev(i,user='a',outcome='failure',ip='192.0.2.1'):return (T+timedelta(seconds=i),ip,user,outcome)
class TestRules(unittest.TestCase):
    def test_repeated(self):self.assertEqual([a['rule'] for a in detect([ev(i) for i in range(6)])],['repeated_failures'])
    def test_spray(self):self.assertEqual([a['rule'] for a in detect([ev(i,str(i)) for i in range(6)])],['password_spray_pattern'])
    def test_success(self):self.assertIn('success_after_failures',[a['rule'] for a in detect([ev(i) for i in range(5)]+[ev(6,outcome='success')])])
    def test_normal(self):self.assertEqual(detect([ev(i*400) for i in range(6)]),[])
    def test_sample(self):self.assertEqual(len(load_events(Path(__file__).parents[1]/'sample/auth.csv')),1000)
