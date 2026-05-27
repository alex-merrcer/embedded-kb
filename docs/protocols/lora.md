# LoRa

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：LoRa 用扩频技术实现公里级的超远距离通信，功耗极低但带宽很小。

## 它解决什么问题？

WiFi、BLE、Zigbee 的通信距离通常在 100 米以内。在农业、林业、水利、环境监测等场景中，传感器可能分布在几公里甚至十几公里范围内，且没有市电供电。LoRa（Long Range）使用 sub-GHz 频段（如中国 470-510 MHz）和扩频调制技术，在极低功耗下实现 5-15 km 的通信距离（开阔地带）。配合 LoRaWAN 网关和网络服务器，可以构建大规模的低功耗广域网（LPWAN）。

LoRa 的核心参数是**扩频因子（Spreading Factor, SF）**。SF 越大，接收灵敏度越高（传输距离越远），但数据速率越低、传输时间越长。SF7 约 5.5 kbps，SF12 约 0.3 kbps（需要 datasheet 验证具体值）。这种距离和速率的权衡是 LoRa 的核心特性。

LoRa 只定义了物理层，LoRa Alliance 定义的 LoRaWAN 是其上层网络协议。LoRaWAN 定义了设备类型（Class A/B/C）、入网流程（OTAA/ABP）、上行/下行消息格式等。在简单场景中也可以直接使用 LoRa 物理层做点对点通信，不依赖 LoRaWAN。

## 嵌入式常见场景

- **农业环境监测**：田间的土壤湿度、温度、光照传感器通过 LoRa 将数据发送到几公里外的基站，基站通过 4G/WiFi 上报云端。电池寿命可达数年。
- **智慧城市**：路灯控制、垃圾桶满溢检测、停车检测等城市基础设施通过 LoRa 联网，单个网关覆盖数百米到几公里范围。
- **水利/气象监测**：河流水位、降雨量、风速等传感器部署在偏远地区，通过 LoRa 定时上报数据。

## 最小代码/电路示例

### LoRa 扩频因子对比

```
┌─────┬───────────┬────────────┬──────────────────┐
│ SF  │ 比特率     │ 灵敏度     │ 适用场景          │
├─────┼───────────┼────────────┼──────────────────┤
│ SF7 │ ~5.5 kbps │ -123 dBm   │ 近距离、频繁上报  │
│ SF8 │ ~3.1 kbps │ -126 dBm   │ 中等距离          │
│ SF9 │ ~1.8 kbps │ -129 dBm   │ 中等距离          │
│ SF10│ ~1.0 kbps │ -132 dBm   │ 较远距离          │
│ SF11│ ~0.5 kbps │ -134 dBm   │ 远距离            │
│ SF12│ ~0.3 kbps │ -137 dBm   │ 最远距离          │
└─────┴───────────┴────────────┴──────────────────┘
注: 具体值需要 datasheet 验证
```

### LoRa 点对点发送示例 (SX1278)

```c
#include "spi.h"
#include "sx1278.h"  // LoRa 芯片驱动

SX1278_t lora;

void LoRa_Init(void) {
    // 初始化 SX1278 模块
    SX1278_init(&lora, 433000000,   // 频率 433 MHz（需要根据地区选择）
                SX1278_POWER_17DBM,  // 发射功率 17 dBm
                SX1278_SF_7,         // 扩频因子 SF7
                SX1278_BW_125KHZ,    // 带宽 125 kHz
                SX1278_CR_4_5,       // 编码率 4/5
                SX1278_CRC_ON);      // CRC 校验开启
}

// LoRa 发送数据
void LoRa_Send(uint8_t *data, uint8_t len) {
    SX1278_transmit(&lora, data, len, 1000);  // 超时 1000ms
}

// LoRa 接收数据
uint8_t LoRa_Receive(uint8_t *buffer, uint8_t max_len) {
    SX1278_receive(&lora, max_len, 5000);  // 接收超时 5000ms
    if (lora.status == SX1278_STATUS_RX_DONE) {
        uint8_t len = SX1278_read(&lora, buffer, max_len);
        return len;
    }
    return 0;
}

// 使用示例
void Sensor_Node_Task(void) {
    char payload[64];
    float temp = ReadTemperature();
    float humi = ReadHumidity();
    snprintf(payload, sizeof(payload), "T:%.1f,H:%.1f", temp, humi);

    LoRa_Send((uint8_t *)payload, strlen(payload));

    // 发送后进入深度休眠，定时唤醒
    EnterDeepSleep(60000);  // 休眠 60 秒
}
```

## 常见错误

1. **占空比（Duty Cycle）违规**：LoRaWAN 规范对 sub-GHz 频段有占空比限制（如欧洲 ISM 频段 1%）。即使点对点通信也应遵守当地法规，否则可能被监管处罚。
2. **频率选择错误**：不同国家/地区的 LoRa 频段不同（中国 470-510 MHz，欧洲 868 MHz，美国 915 MHz）。使用错误的频率不仅不合法，还可能干扰其他设备。
3. **天线不匹配**：LoRa 对天线匹配要求高，天线阻抗不匹配会显著降低传输距离。必须使用与工作频率匹配的天线，有条件应做天线匹配网络调试。
4. **SF 和 BW 参数不对称**：发送端和接收端的扩频因子、带宽、编码率必须完全一致，否则无法解调。
5. **忽略信道活动检测（CAD）**：在共享信道上发送前应先做 CAD，避免与其他 LoRa 设备冲突。

## 调试方法

- **RSSI 和 SNR**：LoRa 接收时可以读取 RSSI（信号强度）和 SNR（信噪比）。RSSI > -120 dBm、SNR > -10 dB 通常可以正常通信（需要 datasheet 验证）。
- **LoRa 网关日志**：如果使用 LoRaWAN，网关的日志可以看到设备的上行帧、RSSI、SF 等信息。
- **频谱分析**：使用频谱仪查看发射频谱是否正确，确认没有杂散发射。
- **距离测试**：从近距离开始逐步增加距离，记录 RSSI 和丢包率，建立链路预算模型。
- **功耗测量**：用示波器或功耗分析仪测量发送、接收、休眠时的电流，确认功耗预算。

## 面试问题

**Q1：LoRa 的扩频因子（SF）如何影响通信性能？**

A：SF 决定了"每个 bit 用多少 chip 表示"。SF 越大：1）接收灵敏度越高（可以解调更弱的信号），传输距离越远。2）数据速率越低，传输相同数据量需要更长时间。3）空中时间（Time on Air）越长，占空比消耗越大。SF 每增加 1，灵敏度约提高 2.5 dB，但速率约降低一半。实际选择需要在距离、速率、功耗之间权衡。

**Q2：LoRa 和 NB-IoT 有什么区别？该选哪个？**

A：LoRa 是非授权频谱技术，NB-IoT 是授权频谱技术（蜂窝网络）。LoRa 优点：无需运营商费用、自建网络灵活、功耗更低。缺点：速率更低、需要自建网关。NB-IoT 优点：运营商覆盖广、QoS 有保障、可漫游。缺点：需要 SIM 卡和流量费、功耗略高。选择建议：如果已有蜂窝覆盖且数据量小，选 NB-IoT；如果偏远地区无蜂窝覆盖，或需要自建网络控制，选 LoRa。

**Q3：LoRaWAN 的 Class A/B/C 有什么区别？**

A：Class A（默认）：设备每次上行后开两个短暂的接收窗口接收下行，功耗最低但下行延迟最大。Class B：设备按固定周期同步接收信标，可以在预定时间接收下行，延迟和功耗居中。Class C：设备除了发送时一直保持接收，下行延迟最低但功耗最高。传感器节点用 Class A，路灯控制用 Class B 或 C。

## 相关链接

- [Zigbee/Thread](zigbee-thread.md) - 近距离 mesh 网络方案
- [MQTT](mqtt.md) - LoRa 数据上传云端的常用协议
- [通信协议总览](index.md)
