# Modbus

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：Modbus 是工业自动化中最古老也最广泛使用的主从通信协议，通过功能码读写寄存器。

## 它解决什么问题？

工业现场有大量设备（PLC、变频器、传感器、仪表）需要互相通信。每个厂商有自己的私有协议，互操作性极差。Modicon（现施耐德）在 1979 年发布了 Modbus 协议，用简单的"读/写寄存器"模型统一了工业设备的数据交换方式。至今 Modbus 仍然是工业自动化中使用最广泛的协议。

Modbus 定义了四种寄存器类型：线圈（Coil，1-bit 读写）、离散输入（Discrete Input，1-bit 只读）、输入寄存器（Input Register，16-bit 只读）、保持寄存器（Holding Register，16-bit 读写）。主站通过功能码（如 03 读保持寄存器、06 写单个寄存器）操作从站的寄存器。

Modbus 有两种传输模式：RTU（Remote Terminal Unit，二进制格式，跑在串口上）和 TCP（以太网）。RTU 使用 CRC-16 校验，帧之间需要 3.5 字符时间的静默间隔作为帧分隔。TCP 使用 MBAP 头（包含事务标识、协议标识、单元标识），基于 TCP 端口 502。

## 嵌入式常见场景

- **PLC 与变频器通信**：PLC 作为 Modbus 主站，通过 RS-485 总线读取变频器的运行频率、电流等参数（读输入寄存器），设置目标频率（写保持寄存器）。
- **智能电表数据采集**：电力监控系统通过 Modbus RTU 读取多个电表的电压、电流、功率、电量等数据。
- **HMI 人机界面**：触摸屏 HMI 通过 Modbus 与 PLC 通信，读取设备状态显示在界面上，同时将操作员的指令写入 PLC。

## 最小代码/电路示例

### Modbus 寄存器类型

```
┌─────────────────┬────────┬────────┬──────────────────────┐
│ 寄存器类型       │ 数据类型 │ 访问   │ 功能码               │
├─────────────────┼────────┼────────┼──────────────────────┤
│ 线圈 (Coil)      │ 1-bit  │ 读写   │ 01 读, 05 写单个      │
│                  │        │        │ 15 写多个             │
│ 离散输入 (DI)     │ 1-bit  │ 只读   │ 02 读                │
│ 输入寄存器 (IR)   │ 16-bit │ 只读   │ 04 读                │
│ 保持寄存器 (HR)   │ 16-bit │ 读写   │ 03 读, 06 写单个      │
│                  │        │        │ 16 写多个             │
└─────────────────┴────────┴────────┴──────────────────────┘
```

### Modbus RTU 帧格式

```
┌──────────┬──────────┬──────────┬──────────┬──────────┐
│ 从站地址  │ 功能码    │ 数据      │ CRC 低   │ CRC 高   │
│ 1 byte   │ 1 byte   │ N bytes  │ 1 byte   │ 1 byte   │
└──────────┴──────────┴──────────┴──────────┴──────────┘

示例: 主站读取从站 1 的保持寄存器 0x0000 起始的 3 个寄存器
请求: 01 03 00 00 00 03 [CRC]
响应: 01 03 06 [数据6字节] [CRC]
```

### Modbus RTU 主站读取示例 (STM32)

```c
#include <stdint.h>
#include <string.h>

// Modbus RTU 请求帧构建
uint16_t modbus_crc16(uint8_t *buf, uint16_t len) {
    uint16_t crc = 0xFFFF;
    for (uint16_t i = 0; i < len; i++) {
        crc ^= buf[i];
        for (uint8_t j = 0; j < 8; j++) {
            if (crc & 0x0001) {
                crc = (crc >> 1) ^ 0xA001;
            } else {
                crc >>= 1;
            }
        }
    }
    return crc;
}

// 读保持寄存器 (功能码 0x03)
int modbus_read_holding_registers(uint8_t slave_addr, uint16_t reg_addr,
                                   uint16_t reg_count, uint16_t *result) {
    uint8_t request[8];
    uint8_t response[256];

    // 构建请求帧
    request[0] = slave_addr;
    request[1] = 0x03;  // 功能码: 读保持寄存器
    request[2] = (reg_addr >> 8) & 0xFF;  // 起始地址高字节
    request[3] = reg_addr & 0xFF;          // 起始地址低字节
    request[4] = (reg_count >> 8) & 0xFF;  // 寄存器数量高字节
    request[5] = reg_count & 0xFF;          // 寄存器数量低字节

    uint16_t crc = modbus_crc16(request, 6);
    request[6] = crc & 0xFF;        // CRC 低字节
    request[7] = (crc >> 8) & 0xFF; // CRC 高字节

    // 发送请求（通过 RS-485）
    RS485_Transmit(request, 8);

    // 接收响应
    uint16_t resp_len = RS485_Receive(response, sizeof(response), 1000);
    if (resp_len < 5) return -1;  // 响应太短

    // 验证 CRC
    uint16_t resp_crc = (response[resp_len - 1] << 8) | response[resp_len - 2];
    if (modbus_crc16(response, resp_len - 2) != resp_crc) return -2;  // CRC 错误

    // 解析数据
    uint8_t byte_count = response[2];
    for (int i = 0; i < reg_count; i++) {
        result[i] = (response[3 + i * 2] << 8) | response[4 + i * 2];
    }

    return 0;  // 成功
}
```

## 常见错误

1. **帧间隔时间不够**：Modbus RTU 要求帧之间有 3.5 字符时间的静默间隔。在 9600 波特率下约为 4ms，在 115200 波特率下约为 0.3ms。如果发送完立即切到接收，可能导致从站误判帧边界。
2. **寄存器地址偏移**：Modbus 协议中寄存器地址从 0 开始，但很多设备文档中的地址从 1 开始（如"寄存器 40001"对应协议地址 0x0000）。需要确认设备文档的地址约定。
3. **字节序问题**：32 位浮点数占用 2 个保持寄存器，不同厂商的字节序（Big-Endian/Little-Endian、字内字节顺序）可能不同，导致读出的浮点数错误。
4. **CRC 计算错误**：CRC-16/Modbus 使用的多项式是 0xA001（反转的 0x8005），初始值是 0xFFFF。实现错误会导致所有通信失败。
5. **超时不处理**：从站可能因为处理慢或故障不响应，主站必须设置合理的超时时间（典型 1-5 秒），超时后应记录错误并继续轮询其他从站。

## 调试方法

- **Modbus Poll/Slave 工具**：Modbus Poll（主站）和 Modbus Slave（从站）是 Windows 上的调试工具，可以手动发送 Modbus 请求，查看响应数据。
- **串口监控**：使用串口监控工具抓取原始数据，对照 Modbus RTU 帧格式逐字节解析。
- **CRC 验证工具**：在线 CRC 计算工具可以验证手动计算的 CRC 是否正确。
- **Wireshark**：对于 Modbus TCP，Wireshark 内置 Modbus 协议解码器，可以直接显示功能码和数据。
- **从站模拟器**：在没有实际设备时，使用 Modbus Slave 模拟从站，验证主站代码的正确性。

## 面试问题

**Q1：Modbus RTU 和 Modbus TCP 有什么区别？**

A：主要区别：1）物理层：RTU 跑在串口（RS-232/RS-485），TCP 跑在以太网。2）帧格式：RTU 使用从站地址 + 功能码 + 数据 + CRC；TCP 使用 MBAP 头（事务ID + 协议ID + 长度 + 单元ID）+ 功能码 + 数据，不需要 CRC（TCP 本身有校验）。3）连接方式：RTU 是主从（一个主站多个从站），TCP 是多对多（多个客户端可以同时连接服务器）。4）速度：TCP 通常更快（100Mbps 以太网 vs 串口）。

**Q2：Modbus 的四种寄存器类型各适合什么场景？**

A：1）线圈（Coil）：开关量控制，如启停电机、开关阀门。2）离散输入（DI）：开关量状态，如限位开关、报警信号。3）输入寄存器（IR）：只读模拟量，如传感器测量值（温度、压力）。4）保持寄存器（HR）：可读写参数，如设定值、配置参数。记忆方法：离散 = 开关量，寄存器 = 模拟量（16 位）；输入 = 只读，保持/线圈 = 读写。

**Q3：如何在 Modbus 中传输浮点数（如温度 25.6°C）？**

A：Modbus 寄存器是 16 位整数，浮点数（32 位 IEEE 754）需要占用 2 个连续的保持寄存器。例如 25.6 的 IEEE 754 表示是 0x41CC0000，存储在两个寄存器中：高 16 位 0x41CC 在寄存器 N，低 16 位 0x0000 在寄存器 N+1。需要注意字节序问题：有些设备用 Big-Endian（ABCD），有些用 Little-Endian（CDAB），还有些用字节交换（BADC）。读取时需要知道设备的字节序约定，否则解析出的浮点数值会错误。

## 相关链接

- [RS-485](rs485.md) - Modbus RTU 的物理层
- [CAN](can.md) - 另一种工业总线协议
- [通信协议总览](index.md)
