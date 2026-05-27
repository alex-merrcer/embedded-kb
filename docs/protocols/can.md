# CAN

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：CAN 是多主仲裁、高可靠性的串行总线，汽车和工业控制的核心通信方式。

## 它解决什么问题？

在汽车和工业环境中，多个电子控制单元（ECU）需要实时交换状态信息。传统的主从式总线（如 RS-485）依赖主机轮询，一旦主机故障整个网络瘫痪。CAN（Controller Area Network）由 Bosch 在 1986 年开发，采用多主架构和基于优先级的非破坏性仲裁机制：任何节点都可以发起传输，当多个节点同时发送时，优先级高的帧会赢得总线控制权，优先级低的自动退出等待重试，不会破坏已传输的数据。

CAN 的差分信号（CANH/CANL）具有很强的抗干扰能力，适合恶劣的电磁环境。内置的 CRC 校验、帧检查、应答机制等五层错误检测，使 CAN 的错误率极低（典型值 < 10^-9）。CAN 2.0A 支持 11 位标准 ID（2048 个），CAN 2.0B 支持 29 位扩展 ID；CAN FD（Flexible Data-rate）将数据段速率提升到 8 Mbps，数据长度从 8 字节扩展到 64 字节。

## 嵌入式常见场景

- **汽车 ECU 通信**：发动机控制器、变速箱、ABS、仪表盘等 ECU 通过 CAN 总线交换信息，如车速、转速、故障码等。一辆现代汽车通常有多条 CAN 总线。
- **工业设备联网**：PLC 与变频器、伺服驱动器之间通过 CANopen 协议通信，实现运动控制和状态监控。
- **医疗设备**：高端医疗设备内部各模块之间使用 CAN 通信，利用其高可靠性和实时性。

## 最小代码/电路示例

### CAN 总线拓扑

```
  ┌──────┐    ┌──────┐    ┌──────┐    ┌──────┐
  │ ECU1 │    │ ECU2 │    │ ECU3 │    │ ECU4 │
  │CAN_H─┼─┬──┼──H   │    │   H──┼──┬──┼─H    │
  │CAN_L─┼─┤  ├──L   │    │   L──┼──┤  ├──L   │
  └──────┘ │  └──────┘    └──────┘ │  └──────┘
           │                       │
          [120Ω]               [120Ω]   ← 终端电阻
           │                       │
           └───────────────────────┘
              CAN 总线 (双绞线)
```

### CAN 帧结构（标准帧）

```
┌─────┬──────┬───┬─────┬────────┬─────┬─────┬─────┐
│ SOF │  ID  │RTR│ IDE │  r0    │ DLC │DATA │ CRC │
│ 1b  │ 11b  │1b │ 1b  │  1b    │ 4b  │0-8B │15b  │
└─────┴──────┴───┴─────┴────────┴─────┴─────┴─────┘
│ ACK │ EOF  │IFS│
│ 2b  │  7b  │ 3b│
└─────┴──────┴───┘
```

### STM32 CAN 初始化与发送示例

```c
#include "stm32f1xx_hal.h"

CAN_HandleTypeDef hcan;

void CAN1_Init(void) {
    hcan.Instance = CAN1;
    hcan.Init.Prescaler = 9;           // 需要 datasheet 验证，基于 APB1 时钟
    hcan.Init.Mode = CAN_MODE_NORMAL;
    hcan.Init.SyncJumpWidth = CAN_SJW_1TQ;
    hcan.Init.TimeSeg1 = CAN_BS1_13TQ;
    hcan.Init.TimeSeg2 = CAN_BS2_2TQ;
    // 例: APB1=36MHz → 36M / (9 * (1+13+2)) = 250 kbps
    HAL_CAN_Init(&hcan);
}

// 发送 CAN 帧
HAL_StatusTypeDef CAN_SendMessage(uint32_t id, uint8_t *data, uint8_t len) {
    CAN_TxHeaderTypeDef header;
    uint32_t mailbox;

    header.StdId = id;
    header.ExtId = 0;
    header.IDE = CAN_ID_STD;
    header.RTR = CAN_RTR_DATA;
    header.DLC = len;

    return HAL_CAN_AddTxMessage(&hcan, &header, data, &mailbox);
}

// 发送示例
uint8_t tx_data[8] = {0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08};
CAN_SendMessage(0x123, tx_data, 8);
```

## 常见错误

1. **终端电阻缺失**：CAN 总线两端必须各接一个 120Ω 终端电阻。缺少终端电阻会导致信号反射，通信不稳定或完全失败。
2. **CANH/CANL 接反**：差分线接反不会损坏器件，但会导致隐性/显性电平反转，通信失败。
3. **波特率不一致**：总线上所有节点必须使用相同的波特率。波特率误差超过一定范围会导致错误帧。
4. **总线负载过高**：发送频率过高导致总线负载率超过 70%，会影响高优先级帧的实时性。应合理规划报文周期。
5. **忽略错误处理**：CAN 控制器有错误计数机制（TEC/REC），当错误计数达到阈值会进入 Bus Off 状态，需要软件正确处理恢复逻辑。

## 调试方法

- **CAN 分析仪**：使用 PCAN、CANoe、Kvaser 等工具抓取总线报文，观察 ID、数据、周期是否正确。
- **终端电阻测量**：断电后用万用表量 CANH 和 CANL 之间的电阻，应约为 60Ω（两个 120Ω 并联）。
- **示波器看差分信号**：显性电平（逻辑 0）CANH-CANL 约 2V（需要 datasheet 验证具体值），隐性电平（逻辑 1）约 0V。
- **Bus Off 排查**：读取 CAN_ESR 寄存器的 TEC/REC 值，如果 TEC > 255 进入 Bus Off，检查是否有硬件故障或波特率不匹配。

## 面试问题

**Q1：CAN 的仲裁机制是什么？为什么叫"非破坏性"？**

A：CAN 使用线与机制进行仲裁。每个节点在发送 ID 的同时也在监听总线。如果一个节点发送隐性位（1）但检测到总线是显性位（0），说明有更高优先级的帧在发送，该节点自动退出发送，等待总线空闲后重试。因为胜出的帧完全不受影响（没有数据损坏），所以叫"非破坏性仲裁"。ID 值越小，优先级越高。

**Q2：CAN 2.0 和 CAN FD 有什么区别？**

A：主要区别：1）数据长度：CAN 2.0 最大 8 字节，CAN FD 最大 64 字节。2）速率：CAN 2.0 最高 1 Mbps；CAN FD 数据段可达 5-8 Mbps（需要 datasheet 验证具体控制器支持），仲裁段仍为 1 Mbps。3）CRC：CAN FD 使用更长的 CRC（17/21 位）以适应更长的数据帧。CAN FD 向后兼容 CAN 2.0，可以混合组网（但 CAN FD 帧会被 CAN 2.0 节点丢弃）。

**Q3：CAN 总线挂载节点数量有上限吗？**

A：理论上，标准 CAN 2.0 可以支持无限节点（因为是总线型拓扑）。实际上受总线电气特性限制，典型值约为 30-110 个节点（取决于收发器和总线长度）。主要限制因素是总线电容和收发器的驱动能力。每个节点会增加总线电容，过多节点会导致信号质量下降。

## 相关链接

- [RS-485](rs485.md) - 另一种工业总线方案
- [Modbus](modbus.md) - 常用于工业自动化的协议
- [通信协议总览](index.md)
