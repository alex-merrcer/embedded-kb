# USB

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：USB 是主从架构的通用串行总线，通过描述符和端点实现"即插即用"。

## 它解决什么问题？

90 年代之前，计算机外设接口五花八门（串口、并口、PS/2、游戏口），每种设备需要专门的接口和驱动。USB（Universal Serial Bus）的诞生目标就是统一这些接口。它采用主从架构（Host/Device），支持热插拔，通过枚举过程自动识别设备类型并加载驱动。

USB 的核心概念是**描述符**和**端点**。描述符是一组结构化数据，告诉主机"我是什么设备、我有哪些功能、我需要什么资源"。端点（Endpoint）是设备侧的通信缓冲区，每个端点有方向（IN/OUT）和类型（控制/批量/中断/等时）。端点 0 是所有设备都有的控制端点，用于枚举和配置。

USB 的版本演进：USB 1.1（12 Mbps）、USB 2.0（480 Mbps）、USB 3.0/3.1/3.2（5-20 Gbps）。在嵌入式中，最常用的是 USB 2.0 Full-Speed（12 Mbps）和 High-Speed（480 Mbps）。

## 嵌入式常见场景

- **USB 虚拟串口（CDC）**：STM32 USB 外设模拟串口，连接电脑后自动识别为 COM 口，速度比硬件 UART 快得多，且不需要 USB 转串口芯片。
- **USB 大容量存储（MSC）**：MCU 将 SD 卡或内部 Flash 暴露为 U 盘，电脑可以直接读写文件。
- **USB HID 设备**：实现键盘、鼠标、游戏手柄等 HID 设备，无需安装驱动，即插即用。

## 最小代码/电路示例

### USB 设备端点模型

```
Host (PC)                          Device (MCU)
┌──────────┐                       ┌──────────────┐
│          │   ┌────────────────┐  │  EP0 (控制)    │  ← 枚举/配置
│  驱动程序 │   │   USB 总线      │  │  EP1 IN (中断) │  ← 上报数据
│          │   │  D+ / D-       │  │  EP2 OUT (批量) │  ← 接收数据
│          │   └────────────────┘  │  EP3 IN (等时)  │  ← 音频/视频流
└──────────┘                       └──────────────┘
```

### USB 描述符层次

```
Device Descriptor (设备描述符)
  ├── Configuration Descriptor (配置描述符)
  │     ├── Interface Descriptor (接口描述符) - 接口 0
  │     │     ├── Endpoint Descriptor (端点描述符)
  │     │     └── Endpoint Descriptor
  │     └── Interface Descriptor - 接口 1
  │           └── Endpoint Descriptor
  └── String Descriptors (字符串描述符)
```

### STM32 USB CDC 初始化概要

```c
// STM32 HAL USB CDC 典型初始化流程
// 需要配合 usbd_conf.c / usbd_cdc_if.c 使用

#include "usbd_core.h"
#include "usbd_cdc.h"

USBD_HandleTypeDef hUsbDevice;

void USB_CDC_Init(void) {
    // 初始化 USB 设备库
    USBD_Init(&hUsbDevice, &CDC_Desc, 0);
    // 注册 CDC 类
    USBD_RegisterClass(&hUsbDevice, &USBD_CDC);
    // 注册接口回调
    USBD_CDC_RegisterInterface(&hUsbDevice, &USBD_CDC_fops);
    // 启动 USB 设备
    USBD_Start(&hUsbDevice);
}

// 通过 USB CDC 发送数据
uint8_t CDC_Transmit(uint8_t *buf, uint16_t len) {
    return CDC_Transmit_FS(buf, len);  // HAL 提供的发送函数
}
```

## 常见错误

1. **D+/D- 电阻错误**：USB Full-Speed 设备需要在 D+ 上接 1.5kΩ 上拉电阻到 3.3V（需要 datasheet 验证），主机靠检测这个上拉来发现设备。不接或接错位置会导致设备无法被识别。
2. **USB 时钟不精确**：USB 对时钟精度要求很高（±0.25%），必须使用外部晶振（HSE），不能用内部 RC 振荡器（HSI）。
3. **端点缓冲区大小不对**：端点的最大包大小（wMaxPacketSize）必须符合 USB 规范，Full-Speed 端点最大 64 字节，超过会导致枚举失败。
4. **枚举过程中断**：枚举过程中（主机读取描述符阶段），如果设备响应太慢或数据错误，主机会复位设备并重试，反复失败会放弃枚举。
5. **供电问题**：USB 设备初始只能消耗 100mA（未枚举），枚举后才能请求更大的电流（最大 500mA @ USB 2.0）。超出限制会被主机断开。

## 调试方法

- **USB 设备管理器**：Windows 设备管理器中查看是否识别到设备。如果显示"未知设备"，说明枚举失败。
- **USB 协议分析仪**：使用 Ellisys、Beagle 等 USB 分析仪抓取完整的枚举过程和数据包，这是调试 USB 问题的终极手段。
- **Wireshark + USBPcap**：免费的软件抓包方案，可以在 Windows 上抓取 USB 数据包。
- **USBD_Status 返回值**：检查 HAL 库中每个 USB 操作的返回值，非 USBD_OK 表示出错。
- **Bus Powered 测试**：先用 Self-Powered 模式（外部供电）测试，排除供电问题后再切换到 Bus-Powered。

## 面试问题

**Q1：USB 的枚举过程是怎样的？**

A：1）设备插入，主机检测到 D+ 或 D- 的上拉电阻，知道有设备连接。2）主机发送复位信号。3）主机向设备的端点 0 发送 GET_DESCRIPTOR 请求，读取设备描述符（18 字节）。4）主机分配地址给设备（SET_ADDRESS）。5）主机读取配置描述符、接口描述符、端点描述符等完整描述符树。6）主机选择一个配置（SET_CONFIGURATION），枚举完成。整个过程对用户透明，即"即插即用"。

**Q2：USB 的四种传输类型各适合什么场景？**

A：1）**控制传输**：用于枚举和配置，有错误重试机制。2）**批量传输**：大数据量、不要求实时性（如 U 盘文件传输），保证数据正确但不保证带宽。3）**中断传输**：小数据量、周期性（如键盘鼠标），保证轮询间隔但不是真正的硬件中断。4）**等时传输**：连续数据流、允许少量丢包（如音频视频），保证带宽但不保证数据正确。

**Q3：USB OTG 是什么？和普通 USB 有什么区别？**

A：USB OTG（On-The-Go）允许设备在 Host 和 Device 角色之间切换。普通 USB 的角色是固定的（电脑是 Host，U 盘是 Device）。OTG 设备通过检测 ID 引脚的电平来决定角色：ID 接地是 Host，悬空是 Device。典型应用：手机（Device）连电脑时是 Device 角色，插 U 盘时切换为 Host 角色。Micro-USB 的第 5 引脚就是 OTG ID 引脚。

## 相关链接

- [UART](uart.md) - 简单的串行通信替代方案
- [通信协议总览](index.md)
