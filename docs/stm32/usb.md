# USB

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：USB 是一种主从式串行通信协议，STM32 可以作为 USB 设备（Device）连接到 PC，实现虚拟串口、HID 设备、大容量存储等功能。

## 它解决什么问题？

在现代嵌入式产品中，USB 接口几乎无处不在：充电、数据传输、固件升级、调试通信。与 UART 相比，USB 速度更快（Full-Speed 12Mbps，High-Speed 480Mbps）、支持热插拔、可以供电、且 PC 端无需额外硬件（USB 口是标配）。对于需要与 PC 通信的产品，USB 是最自然的选择。

STM32 的 USB 外设可以配置为 Device（设备）模式或 Host（主机）模式。作为 Device 时，STM32 模拟成 USB 鼠标、键盘、串口、U 盘等设备，插入 PC 即可使用。作为 Host 时，STM32 可以读取 U 盘、连接 USB 键盘等。最常见的应用是 USB CDC（虚拟串口），替代传统的 UART + USB 转串口方案。

## USB 设备类（Device Class）

| 类型 | 说明 | 典型用途 |
|------|------|----------|
| CDC (Communication Device Class) | 虚拟串口 | 调试通信、AT 指令 |
| HID (Human Interface Device) | 人机接口 | 键盘、鼠标、游戏手柄 |
| MSC (Mass Storage Class) | 大容量存储 | U 盘、SD 卡读卡器 |
| DFU (Device Firmware Upgrade) | 固件升级 | OTA 通过 USB 升级固件 |
| Audio | 音频设备 | USB 声卡、麦克风 |
| Video | 视频设备 | USB 摄像头 |

## USB 描述符

USB 设备通过描述符向主机报告自己的身份和能力：

- **设备描述符**：厂商 ID（VID）、产品 ID（PID）、设备类、最大包大小。
- **配置描述符**：供电方式、功耗、接口数量。
- **接口描述符**：设备类、子类、协议。
- **端点描述符**：传输类型（控制/批量/中断/等时）、方向、最大包大小。
- **字符串描述符**：可读的厂商名、产品名、序列号。

## 嵌入式常见场景

- **虚拟串口（CDC）**：最常用，MCU 通过 USB 发送数据到 PC，PC 端看到一个 COM 口，无需额外驱动。
- **USB HID**：无需安装驱动，即插即用。用于自定义控制面板、数据采集器。
- **USB 大容量存储**：将 MCU 的 Flash 或 SD 卡模拟成 U 盘，PC 可以直接读写文件。
- **DFU 固件升级**：通过 USB 接口升级固件，无需 J-Link 等调试器。

## 最小代码示例

```c
// STM32F4xx - USB CDC 虚拟串口 (使用 STM32 USB Device Library)
// 需要 STM32CubeMX 生成 USB 中间件代码，此处展示关键初始化和使用

#include "usbd_core.h"
#include "usbd_cdc.h"
#include "usbd_cdc_if.h"

USBD_HandleTypeDef hUsbDevice;

void USB_CDC_Init(void)
{
    // 初始化 USB Device 库
    USBD_Init(&hUsbDevice, &CDC_Desc, 0);

    // 注册 CDC 类
    USBD_RegisterClass(&hUsbDevice, USBD_CDC_CLASS);

    // 注册 CDC 接口回调
    USBD_CDC_RegisterInterface(&hUsbDevice, &USBD_CDC_fops);

    // 启动 USB Device
    USBD_Start(&hUsbDevice);
}

// 通过 USB CDC 发送数据
void USB_CDC_Transmit(uint8_t *data, uint16_t len)
{
    CDC_Transmit_FS(data, len);
}

// USB CDC 接收回调 (在 usbd_cdc_if.c 中实现)
static int8_t CDC_Receive_FS(uint8_t *Buf, uint32_t *Len)
{
    // 处理接收到的数据
    // Buf 是数据缓冲区，Len 是数据长度
    // 处理完成后调用 USBD_CDC_ReceivePacket() 准备下一次接收
    USBD_CDC_SetRxBuffer(&hUsbDevice, &Buf[0]);
    USBD_CDC_ReceivePacket(&hUsbDevice);
    return USBD_OK;
}

// USB 引脚配置 (通常由 CubeMX 生成)
// PA11 = USB_DM, PA12 = USB_DP (需要 datasheet 验证)
// USB 需要 48MHz 时钟，通常由 PLL 提供
```

## 常见错误

1. **48MHz 时钟配置错误**：USB Full-Speed 需要精确的 48MHz 时钟。PLL 分频系数必须能从 HSE 整除得到 48MHz。如果时钟不准，USB 枚举会失败。
2. **USB 引脚上拉电阻**：USB D+ 线需要一个 1.5K 欧姆的上拉电阻到 3.3V，告诉主机有设备连接。部分 STM32 内部集成了这个上拉，但有些需要外部加上。
3. **VID/PID 未申请**：产品量产需要向 USB-IF 申请自己的 VID/PID。开发阶段可以使用 ST 的 VID 或临时 PID，但不能用于商业产品。
4. **端点缓冲区大小不够**：USB Full-Speed 的端点最大包大小通常 64 字节。如果一次发送超过 64 字节，需要分包处理。
5. **枚举失败不重试**：USB 枚举过程可能因为时序问题偶尔失败，应该支持重新枚举（如拔插或软件复位 USB）。

## 调试方法

- **设备管理器查看**：Windows 设备管理器中查看 USB 设备是否正确枚举，是否有黄色感叹号。
- **USB 分析仪**：使用 Ellisys、Beagle 等 USB 分析仪捕获 USB 协议数据，分析枚举过程和数据传输。
- **Wireshark + USBPcap**：在 PC 端用 Wireshark 抓取 USB 数据包，免费但功能有限。
- **串口调试**：如果 CDC 功能有问题，先用 UART 确认 MCU 程序逻辑是否正确。
- **USB 状态机查看**：在调试器中查看 USB 设备状态（USBD_StateTypeDef），确认是否进入 CONFIGURED 状态。

## 面试问题

**Q1：USB 的四种传输类型有什么区别？**

(1) 控制传输（Control）：用于枚举和配置，有固定的 SETUP-DATA-STATUS 三阶段，保证可靠；(2) 批量传输（Bulk）：大数据量传输，如文件传输，没有带宽保证但有错误重传；(3) 中断传输（Interrupt）：周期性小数据传输，如 HID 键盘，有最大延迟保证；(4) 等时传输（Isochronous）：实时数据流，如音频/视频，没有错误重传但有带宽保证。CDC 类使用批量传输收发数据，控制传输进行配置。

**Q2：USB 枚举过程是怎样的？**

(1) 设备插入，主机检测到 D+ 上拉；(2) 主机复位总线；(3) 主机发送 GET_DESCRIPTOR 请求获取设备描述符；(4) 主机分配地址（SET_ADDRESS）；(5) 主机获取配置描述符、接口描述符、端点描述符；(6) 主机发送 SET_CONFIGURATION 选择配置；(7) 设备进入 CONFIGURED 状态，可以正常通信。整个过程由 USB 协议栈自动处理，应用层不需要关心。

**Q3：STM32 的 USB 和 CAN 共用中断有什么影响？**

部分 STM32 型号（如 STM32F103）的 USB 和 CAN 共享 SRAM 区域，不能同时使用。这是因为 USB 和 CAN 的数据缓冲区地址有冲突。在选型时需要注意这一点。STM32F4 系列改进了这个问题，USB 和 CAN 可以同时使用，但仍然需要注意 SRAM 资源分配。

## 相关链接

- [系统时钟 RCC](rcc-clock.md)（USB 需要 48MHz 时钟）
- [GPIO](gpio.md)（USB 引脚配置）
- [中断与 NVIC](nvic-interrupts.md)（USB 中断）
- [DMA](dma.md)（USB 通常使用专用 FIFO，不使用通用 DMA）
- [UART/USART](uart.md)（USB CDC 替代传统串口）
