import unittest

import tests  # noqa: F401 - menambahkan webui/ ke sys.path
from tests.helpers import parse_stripped
import resources


HW_XML = """
<rpc-reply xmlns="urn:ietf:params:xml:ns:netconf:base:1.0">
  <data>
    <debug xmlns="urn:huawei:yang:huawei-debug">
      <cpu-infos>
        <cpu-info>
          <position>0</position>
          <overload-threshold>90</overload-threshold>
          <unoverload-threshold>75</unoverload-threshold>
          <system-cpu-usage>18</system-cpu-usage>
          <current-overload-state>unoverload</current-overload-state>
        </cpu-info>
      </cpu-infos>
      <memory-infos>
        <memory-info>
          <position>0</position>
          <os-memory-total>2048000</os-memory-total>
          <os-memory-use>1024000</os-memory-use>
          <os-memory-free>1024000</os-memory-free>
          <os-memory-usage>50</os-memory-usage>
          <do-memory-total>1024000</do-memory-total>
          <do-memory-use>409600</do-memory-use>
          <do-memory-usage>40</do-memory-usage>
        </memory-info>
      </memory-infos>
    </debug>
    <driver xmlns="urn:huawei:yang:huawei-driver">
      <temperatures>
        <temperature>
          <position>0</position><pcb-name>ATN910C-G</pcb-name><channel>0</channel>
          <state>normal</state><current-temperature>44</current-temperature>
          <minor-alarm-threshold>75</minor-alarm-threshold>
          <major-alarm-threshold>85</major-alarm-threshold>
          <fatal-alarm-threshold>95</fatal-alarm-threshold>
        </temperature>
      </temperatures>
      <voltageinfos>
        <voltageinfo>
          <position>0</position><pcb-name>ATN910C-G</pcb-name><channel>0</channel>
          <state>normal</state><current-voltage>12.05</current-voltage><required-voltage>12.00</required-voltage>
        </voltageinfo>
      </voltageinfos>
    </driver>
    <devm xmlns="urn:huawei:yang:huawei-devm">
      <chassiss>
        <chassis><position>1</position><type>ATN910C-G</type><slot-num>3</slot-num><board-num>1</board-num><fan-num>1</fan-num><power-num>2</power-num></chassis>
      </chassiss>
      <mpu-boards>
        <mpu-board>
          <position>0</position><board-type>ATN-910C-G</board-type><ls-role>master</ls-role><is-register>true</is-register>
          <sdram-size>2048</sdram-size><flash-size>512</flash-size><up-time>12345</up-time>
        </mpu-board>
      </mpu-boards>
      <cf-cards>
        <cf-card>
          <position>0</position><serial-number>SN1234</serial-number><card-type>cfcard</card-type>
          <memory-size>1000000</memory-size><memory-used>250000</memory-used><memory-free>750000</memory-free>
        </cf-card>
      </cf-cards>
      <driver xmlns="urn:huawei:yang:huawei-driver">
        <fans>
          <fan><position>1</position><board-type>FAN</board-type><work-mode>auto</work-mode><speed>45</speed><monitor-cable-state>normal</monitor-cable-state></fan>
        </fans>
        <power-supplys>
          <power-supply>
            <position>PWR1</position><board-type>AC</board-type><work-mode>normal</work-mode><monitor-cable-state>minor-alarm</monitor-cable-state>
            <power-environments><power-environment><pem-index>1</pem-index><voltage-value>220.5</voltage-value><power-value>38.2</power-value></power-environment></power-environments>
          </power-supply>
        </power-supplys>
      </driver>
    </devm>
    <system-resources-usage xmlns="urn:huawei:yang:huawei-system-resources-usage">
      <resources>
        <resource><slot>0</slot><resource-name>ipv4-fib</resource-name><total>10000</total><allocated>1200</allocated><free>8800</free></resource>
      </resources>
    </system-resources-usage>
  </data>
</rpc-reply>
"""


class TestResources(unittest.TestCase):
    def test_parse_resources_and_filter_tuple(self):
        self.assertIsInstance(resources.FILTER_HW, tuple)
        d = resources.parse_resources(parse_stripped(HW_XML))
        self.assertEqual(d["summary"]["cpu_max"], 18)
        self.assertEqual(d["summary"]["mem_max"], 50)
        self.assertEqual(d["summary"]["temp_max"], 44)
        self.assertEqual(d["summary"]["storage_max"], 25.0)
        self.assertEqual(d["summary"]["abnormal_sensors"], 1)
        self.assertEqual(d["boards"][0]["board_type"], "ATN-910C-G")
        self.assertEqual(d["fans"][0]["speed"], 45)
        self.assertEqual(d["power_supplies"][0]["environments"][0]["power"], "38.2")

    def test_plug_cable_state_is_normal_and_unplug_is_abnormal(self):
        xml = HW_XML.replace("<monitor-cable-state>normal</monitor-cable-state>", "<monitor-cable-state>plug</monitor-cable-state>")
        xml = xml.replace("<monitor-cable-state>minor-alarm</monitor-cable-state>", "<monitor-cable-state>plug</monitor-cable-state>")
        d = resources.parse_resources(parse_stripped(xml))
        self.assertEqual(d["summary"]["abnormal_sensors"], 0)

        xml_unplug = xml.replace("<monitor-cable-state>plug</monitor-cable-state>", "<monitor-cable-state>un-plug</monitor-cable-state>", 1)
        d2 = resources.parse_resources(parse_stripped(xml_unplug))
        self.assertEqual(d2["summary"]["abnormal_sensors"], 1)
        self.assertEqual(d["table_resources"][0]["usage_pct"], 12.0)
