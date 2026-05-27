# BLE

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：BLE 是专为低功耗设计的无线协议，通过广播和 GATT 服务实现设备间的短距离交互。

## 它解决什么问题？

经典蓝牙（Bluetooth Classic）设计用于持续的数据流传输（如音频），功耗较高，不适合电池供电的小型设备。BLE（Bluetooth Low Energy，蓝牙低功耗）是蓝牙 4.0 引入的全新协议栈，专门为间歇性小数据量传输设计。一颗纽扣电池可以支撑 BLE 设备运行数月甚至数年。

BLE 的核心架构基于 GAP（Generic Access Profile）和 GATT（Generic Attribute Profile）。GAP 定义了设备如何被发现（广播）和连接；GATT 定义了连接后如何交换数据——通过"服务-特征值"的层次结构组织数据，每个特征值有属性（读/写/通知）和值。

BLE 的典型工作模式是：设备大部分时间在广播（advertising），手机扫描发现后建立连接，通过 GATT 读写数据，交互完成后断开，设备继续广播。这种"连接-交互-断开"的模式使得功耗极低。

## 嵌入式常见场景

- **可穿戴设备**：智能手环通过 BLE 将心率、步数、睡眠数据同步到手机 APP。GATT 服务中定义心率特征值，手机订阅通知（notification）即可实时接收数据。
- **蓝牙信标（Beacon）**：商场、博物馆中的 iBeacon/Eddystone 信标持续广播位置信息，手机 APP 接收广播后推送相关内容。
- **无线遥控/配置**：通过 BLE 连接设备，用手机 APP 修改设备参数（如智能灯的颜色、温控器的目标温度）。

## 最小代码/电路示例

### BLE GAP 状态机

```
┌──────────┐    广播    ┌──────────┐
│   待机   │───────────→│  广播中   │
│  (Idle)  │←───────────│(Advertising)│
└──────────┘    停止    └─────┬────┘
      │                       │ 手机连接
      │                       ↓
      │               ┌──────────┐
      └───────────────│  已连接   │
                      │(Connected)│
                      └──────────┘
```

### GATT 数据结构

```
GATT Server (设备侧)
├── Service: 心率服务 (UUID: 0x180D)
│   ├── Characteristic: 心率测量值 (UUID: 0x2A37)
│   │   ├── Properties: Notify
│   │   └── Value: [flags, heart_rate]
│   └── Characteristic: 传感器位置 (UUID: 0x2A38)
│       ├── Properties: Read
│       └── Value: 0x01 (胸部)
├── Service: 电池服务 (UUID: 0x180F)
│   └── Characteristic: 电池电量 (UUID: 0x2A19)
│       ├── Properties: Read, Notify
│       └── Value: 85 (%)
└── Service: 设备信息服务 (UUID: 0x180A)
    ├── Characteristic: 厂商名 (UUID: 0x2A29)
    └── Characteristic: 固件版本 (UUID: 0x2A26)
```

### BLE 广播数据示例 (nRF SDK)

```c
#include "ble_advdata.h"
#include "ble_gap.h"

// 设置广播数据
static void advertising_init(void) {
    ble_advdata_t advdata;
    memset(&advdata, 0, sizeof(advdata));

    // 设备名称
    ble_advdata_manuf_data_t manuf_data;
    uint8_t data[] = {0x01, 0x02, 0x03};  // 自定义数据
    manuf_data.company_identifier = 0xFFFF;  // 测试用厂商 ID
    manuf_data.data.p_data = data;
    manuf_data.data.size = sizeof(data);

    advdata.name_type = BLE_ADVDATA_FULL_NAME;
    advdata.flags = BLE_GAP_ADV_FLAGS_LE_ONLY_GENERAL_DISC_MODE;
    advdata.p_manuf_specific_data = &manuf_data;

    // 设置广播数据 (最大 31 字节)
    ble_advdata_encode(&advdata, m_adv_data.adv_data.p_data,
                       &m_adv_data.adv_data.len);

    // 配置广播参数
    ble_gap_adv_params_t adv_params;
    memset(&adv_params, 0, sizeof(adv_params));
    adv_params.type = BLE_GAP_ADV_TYPE_ADV_IND;  // 可连接广播
    adv_params.interval = MSEC_TO_UNITS(100, UNIT_0_625_MS);  // 100ms 广播间隔
    adv_params.timeout = 0;  // 永不超时
    sd_ble_gap_adv_set_configure(&m_adv_handle, &m_adv_data, &adv_params);
}
```

## 常见错误

1. **广播数据超长**：BLE 广播包最大 31 字节（Legacy Advertising），超过会被截断。需要合理规划设备名称、厂商数据、UUID 的空间分配。
2. **连接参数不合理**：连接间隔（Connection Interval）太短导致功耗高，太长导致响应慢。典型值 7.5ms-4s，需要根据应用场景选择。
3. **MTU 协商失败**：BLE 默认 MTU 23 字节（实际有效负载 20 字节），发送大数据需要协商更大的 MTU（最大 512 字节）。如果双方 MTU 不一致，以较小的为准。
4. **GATT 数据库配置错误**：UUID 格式不正确（16-bit 标准 UUID vs 128-bit 自定义 UUID）、属性权限设置不当（如需要加密但未配对）会导致读写失败。
5. **广播间隔和占空比**：广播间隔太短会增加功耗和信道拥堵，太长会导致设备发现慢。典型值 100ms-1s。

## 调试方法

- **nRF Connect APP**：Nordic 出品的手机 APP，可以扫描 BLE 设备、查看广播数据、连接后浏览 GATT 服务和特征值、读写数据、订阅通知。
- **BLE 抓包**：使用 nRF Sniffer（配合 Wireshark）或 Ellisys BLE 分析仪抓取空口数据包，分析广播内容、连接参数、GATT 交互。
- **日志打印**：在 GATT 读写回调函数中打印事件类型、UUID、数据内容，确认数据交互是否正确。
- **功耗测量**：使用 Power Profiler Kit（PPK）或示波器测量电流波形，确认广播和连接时的功耗是否符合预期。

## 面试问题

**Q1：BLE 的广播（Advertising）和通知（Notification）有什么区别？**

A：广播是设备未连接时向外发送数据的方式，任何扫描者都可以接收到，数据量限于 31 字节。通知是设备已连接后，通过 GATT 向已连接的客户端推送数据的方式，数据量可以更大（受 MTU 限制）。广播用于"让别人发现我"，通知用于"已连接后实时推送数据"。

**Q2：BLE 的连接间隔（Connection Interval）是什么？如何选择？**

A：连接间隔是主设备和从设备之间通信的周期，范围 7.5ms 到 4s。间隔越短，数据延迟越低但功耗越高；间隔越长，功耗越低但响应越慢。典型选择：实时交互（遥控器）用 15-30ms，数据同步（传感器）用 100-500ms，低功耗监测用 1-4s。

**Q3：BLE 5.0 相比 4.2 有哪些重要改进？**

A：1）2M PHY：物理层速率翻倍（2 Mbps），减少传输时间。2）Long Range（Coded PHY）：使用前向纠错编码，传输距离可达数倍（理论 1km+）。3）扩展广播（Extended Advertising）：广播数据从 31 字节扩展到 255 字节。4）Periodic Advertising：周期性广播，无需连接即可同步数据。这些改进让 BLE 在更多场景中替代 WiFi 和 Zigbee。

## 相关链接

- [WiFi](wifi.md) - 高带宽无线方案
- [Zigbee/Thread](zigbee-thread.md) - 另一种低功耗无线网状网络
- [通信协议总览](index.md)
