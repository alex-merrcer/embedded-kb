# CAN

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：CAN（Controller Area Network）是一种多主控的差分串行总线，专为汽车和工业环境设计，具有高可靠性和强大的错误检测能力。

## 它解决什么问题？

在汽车电子和工业控制中，多个 ECU（电子控制单元）需要实时交换数据：发动机控制器发送转速、变速箱控制器发送档位、车身控制器发送车门状态。这些通信要求：(1) 高可靠性，不能因为一个节点故障导致整个网络瘫痪；(2) 实时性，关键数据（如刹车信号）必须优先传输；(3) 抗干扰，汽车和工厂环境电磁干扰很强。

CAN 总线完美解决了这些问题：采用差分信号（CAN_H 和 CAN_L）抗干扰能力强；通过 ID 优先级实现非破坏性仲裁（高优先级的帧不会被打断）；内置 CRC、ACK、帧检查等多重错误检测机制；任何节点都可以检测到错误并自动重发。CAN 最高速率 1Mbps（标准 CAN），CAN FD 可达 8Mbps。

## CAN 帧格式

| 帧类型 | 说明 |
|--------|------|
| 数据帧 | 传输数据，最常用。包含 ID、DLC（0-8 字节数据）、CRC |
| 远程帧 | 请求其他节点发送数据，不包含数据段 |
| 错误帧 | 检测到错误时发送，通知其他节点 |
| 过载帧 | 请求延迟发送 |

数据帧结构：
```
帧起始(1bit) | 仲裁段(11/29bit ID + RTR) | 控制段(DLC) | 数据段(0-8字节) | CRC段(15bit) | ACK段(2bit) | 帧结束(7bit)
```

## CAN 过滤器

STM32 的 CAN 控制器内置过滤器，可以只接收关心的 ID，减少 CPU 负担：

- **掩码模式**：指定哪些位必须匹配。如 ID=0x100, Mask=0x7F0，则接收 ID 0x100-0x10F。
- **列表模式**：指定具体的 ID 列表，只接收列表中的 ID。
- **过滤器组**：STM32F1 有 14 个过滤器组（CAN1），F4 有 28 个（CAN1+CAN2 共享）。

## 嵌入式常见场景

- **汽车电子**：OBD-II 诊断接口、ECU 间通信、车身控制网络。
- **工业自动化**：PLC 与远程 IO 通信、电机驱动器控制、CANopen 协议栈。
- **无人机/机器人**：飞控与电调通信（DShot 协议基于 CAN）、多传感器数据融合。

## 最小代码示例

```c
// STM32F4xx - CAN1 发送和接收 (PB8=CAN_RX, PB9=CAN_TX)
#include "stm32f4xx_hal.h"

CAN_HandleTypeDef hcan1;

void CAN1_Init(void)
{
    __HAL_RCC_CAN1_RCC_ENABLE();
    __HAL_RCC_GPIOB_RCC_ENABLE();

    // PB8=CAN_RX, PB9=CAN_TX
    GPIO_InitTypeDef gpio = {0};
    gpio.Pin = GPIO_PIN_8 | GPIO_PIN_9;
    gpio.Mode = GPIO_MODE_AF_PP;
    gpio.Pull = GPIO_NOPULL;
    gpio.Speed = GPIO_SPEED_FREQ_HIGH;
    gpio.Alternate = GPIO_AF9_CAN1;
    HAL_GPIO_Init(GPIOB, &gpio);

    // CAN 基本配置
    hcan1.Instance = CAN1;
    hcan1.Init.Prescaler = 6;           // 需要根据 APB1 时钟计算
    hcan1.Init.Mode = CAN_MODE_NORMAL;
    hcan1.Init.SyncJumpWidth = CAN_SJW_1TQ;
    hcan1.Init.TimeSeg1 = CAN_BS1_8TQ;  // 需要 datasheet 验证
    hcan1.Init.TimeSeg2 = CAN_BS2_7TQ;
    hcan1.Init.TimeTriggeredMode = DISABLE;
    hcan1.Init.AutoBusOff = ENABLE;
    hcan1.Init.AutoWakeUp = DISABLE;
    hcan1.Init.AutoRetransmission = ENABLE;
    hcan1.Init.ReceiveFifoLocked = DISABLE;
    hcan1.Init.TransmitFifoPriority = DISABLE;
    HAL_CAN_Init(&hcan1);

    // 配置过滤器：接收所有 ID
    CAN_FilterTypeDef filter = {0};
    filter.FilterBank = 0;
    filter.FilterMode = CAN_FILTERMODE_IDMASK;
    filter.FilterScale = CAN_FILTERSCALE_32BIT;
    filter.FilterIdHigh = 0;
    filter.FilterIdLow = 0;
    filter.FilterMaskIdHigh = 0;
    filter.FilterMaskIdLow = 0;
    filter.FilterFIFOAssignment = CAN_RX_FIFO0;
    filter.FilterActivation = ENABLE;
    HAL_CAN_ConfigFilter(&hcan1, &filter);

    HAL_CAN_Start(&hcan1);
}

// CAN 发送数据帧
HAL_StatusTypeDef CAN_Send(uint32_t id, uint8_t *data, uint8_t len)
{
    CAN_TxHeaderTypeDef header = {0};
    header.StdId = id;
    header.RTR = CAN_RTR_DATA;
    header.DLC = len;
    header.IDE = CAN_ID_STD;

    uint32_t mailbox;
    return HAL_CAN_AddTxMessage(&hcan1, &header, data, &mailbox);
}

// CAN 接收数据帧
HAL_StatusTypeDef CAN_Receive(CAN_RxHeaderTypeDef *header, uint8_t *data)
{
    if (HAL_CAN_GetRxFifoFillLevel(&hcan1, CAN_RX_FIFO0) > 0)
    {
        return HAL_CAN_GetRxMessage(&hcan1, CAN_RX_FIFO0, header, data);
    }
    return HAL_ERROR;
}
```

## 常见错误

1. **终端电阻缺失**：CAN 总线两端必须接 120 欧姆终端电阻，否则信号反射严重，通信不稳定。很多初学者忘记接电阻导致无法通信。
2. **波特率计算错误**：CAN 波特率 = APB1 时钟 / (Prescaler * (BS1 + BS2 + 1))。必须保证总线上所有节点的波特率和采样点一致。
3. **过滤器配置不当**：过滤器配置过于严格导致丢帧，或过于宽松导致 CPU 被大量无关帧淹没。
4. **总线错误不处理**：CAN 有完善的错误处理机制（错误计数器、Bus-Off 状态），如果不对错误状态做处理，节点可能进入 Bus-Off 后无法自动恢复。
5. **CAN_H 和 CAN_L 接反**：差分信号线接反会导致所有节点都无法通信。

## 调试方法

- **CAN 分析仪**：使用 PCAN、ZLG CANalyst 等工具捕获总线数据，可以解析 ID、数据内容和错误帧。
- **示波器差分测量**：测量 CAN_H 和 CAN_L 之间的差分电压，确认显性/隐性电平是否正确。
- **终端电阻测量**：断电后用万用表测量总线两端电阻，应该是 60 欧姆（两个 120 并联）。
- **错误计数器查看**：在调试器中查看 CAN->ESR 寄存器的 TEC（发送错误计数器）和 REC（接收错误计数器）。
- **自发自收测试**：将 CAN 控制器设为回环模式（Loopback），自己发自己收，验证配置是否正确。

## 面试问题

**Q1：CAN 的非破坏性仲裁是怎么实现的？**

当多个节点同时发送数据时，CAN 通过 ID 的二进制值进行仲裁：ID 值越小优先级越高。仲裁过程中，每个节点一边发送一边监听总线。如果节点发送的是隐性位（1）但检测到总线是显性位（0），说明有更高优先级的帧在发送，该节点自动退出仲裁，转为接收状态。退出的节点不会丢失数据，等总线空闲后自动重发。这种机制保证了高优先级帧的实时性。

**Q2：CAN 的错误处理机制有哪些？**

CAN 有 5 种错误检测机制：(1) 位错误：发送节点回读总线，检测到不一致则报错；(2) CRC 错误：接收节点计算 CRC 与帧中的 CRC 对比；(3) 格式错误：固定格式段的位不符合规范；(4) ACK 错误：发送节点没有检测到 ACK；(5) 填充错误：连续 6 个相同位违反位填充规则。错误计数器超过 255 时节点进入 Bus-Off 状态。

**Q3：标准 CAN 和 CAN FD 有什么区别？**

CAN FD（Flexible Data-rate）是 CAN 的升级版，主要改进：(1) 数据段传输速率可达 8Mbps（标准 CAN 最高 1Mbps）；(2) 数据长度从 8 字节扩展到 64 字节；(3) 仲裁段仍使用标准速率以保持兼容性。CAN FD 需要支持 FD 的控制器和收发器，软件协议也有差异。在汽车领域，CAN FD 正在逐步替代标准 CAN。

## 相关链接

- [系统时钟 RCC](rcc-clock.md)（CAN 时钟配置）
- [GPIO](gpio.md)（CAN 引脚复用）
- [中断与 NVIC](nvic-interrupts.md)（CAN 中断接收）
- [DMA](dma.md)（CAN 通常不使用 DMA，但可配合使用）
