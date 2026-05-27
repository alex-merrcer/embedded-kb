# 1-Wire

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：1-Wire 只用一根数据线就能通信和供电，最典型的代表是 DS18B20 温度传感器。

## 它解决什么问题？

在很多应用中，我们只需要偶尔读取一个温度值或识别一个设备 ID，但为此专门拉电源线和信号线太麻烦。Dallas Semiconductor（现 Maxim/ADI）的 1-Wire 协议用一根数据线（加上地线）同时完成数据传输和设备供电。每个 1-Wire 设备都有全球唯一的 64 位 ROM ID，可以在同一总线上挂多个设备并逐一寻址。

1-Wire 的"寄生供电"（parasitic power）模式让设备从数据线获取能量，无需外部电源。设备内部有一个电容，在数据线高电平时充电，低电平时用电容中存储的能量完成通信。这使得布线极为简单：一根数据线 + 一根地线即可。

1-Wire 的缺点也很明显：速率低（标准 16.3 kbps），不适合高速数据传输。但在温度监测、身份识别、电池管理等低速场景中，它的简洁性无可替代。

## 嵌入式常见场景

- **多点温度监测**：一根总线上挂多个 DS18B20 温度传感器（每个有唯一 ID），MCU 逐一读取温度值。常用于机房温控、冷链物流、农业大棚。
- **iButton 身份识别**：DS1990A iButton 用于门禁系统，每个按钮有唯一 ID，触碰读取器即可完成身份验证。
- **电池包管理**：DS2438 等 1-Wire 器件用于电池电量监测，通过一根线读取电压、电流、温度。

## 最小代码/电路示例

### DS18B20 连接方式

```
方式一：外部供电                方式二：寄生供电
┌──────────┐                  ┌──────────┐
│   MCU    │                  │   MCU    │
│   GPIO ──┼──┬── DQ          │   GPIO ──┼────── DQ
│          │  │               │          │
│   3.3V ──┼──┤── VDD         │   3.3V ──┼──┐ (可选上拉到VCC)
│          │  │               └──────────┘  │
│   GND ───┼──┴── GND                       │
└──────────┘                  DS18B20        [4.7kΩ]
             [4.7kΩ]          VDD接到GND         │
              上拉电阻          (寄生供电)         VCC

DS18B20 引脚:
  GND ─┤├─ DQ ─┤├─ VDD
  (扁平面朝自己, 左起)
```

### DS18B20 读取温度代码

```c
#include "stm32f1xx_hal.h"

#define DS18B20_PORT  GPIOA
#define DS18B20_PIN   GPIO_PIN_1

// 1-Wire 时序基于 1us 延时，需要精确延时函数

// 复位脉冲并检测存在脉冲
uint8_t DS18B20_Reset(void) {
    uint8_t presence;
    HAL_GPIO_WritePin(DS18B20_PORT, DS18B20_PIN, GPIO_PIN_RESET);
    delay_us(480);  // 拉低 480us
    HAL_GPIO_WritePin(DS18B20_PORT, DS18B20_PIN, GPIO_PIN_SET);
    delay_us(60);   // 等待 60us
    presence = HAL_GPIO_ReadPin(DS18B20_PORT, DS18B20_PIN);
    delay_us(420);  // 等待时隙结束
    return !presence;  // 0 = 设备存在
}

// 写一个 bit
void DS18B20_WriteBit(uint8_t bit) {
    HAL_GPIO_WritePin(DS18B20_PORT, DS18B20_PIN, GPIO_PIN_RESET);
    delay_us(2);
    if (bit) {
        HAL_GPIO_WritePin(DS18B20_PORT, DS18B20_PIN, GPIO_PIN_SET);
    }
    delay_us(60);
    HAL_GPIO_WritePin(DS18B20_PORT, DS18B20_PIN, GPIO_PIN_SET);
}

// 读取温度值（简化版，不含 ROM 命令）
float DS18B20_ReadTemp(void) {
    uint8_t lsb, msb;
    int16_t raw;
    float temp;

    DS18B20_Reset();
    DS18B20_WriteByte(0xCC);  // Skip ROM（单设备时）
    DS18B20_WriteByte(0x44);  // 启动温度转换
    HAL_Delay(750);            // 等待转换完成 (12-bit 精度)

    DS18B20_Reset();
    DS18B20_WriteByte(0xCC);  // Skip ROM
    DS18B20_WriteByte(0xBE);  // 读取暂存器
    lsb = DS18B20_ReadByte();
    msb = DS18B20_ReadByte();
    raw = (msb << 8) | lsb;
    temp = raw / 16.0f;       // 12-bit 精度，每单位 0.0625°C

    return temp;
}
```

## 常见错误

1. **上拉电阻缺失**：1-Wire 数据线必须接 4.7kΩ 上拉电阻。不加上拉会导致总线无法拉高，通信完全失败。
2. **时序不精确**：1-Wire 的时序要求严格（微秒级），使用 HAL_Delay 最小单位是 1ms，必须用定时器或 DWT 实现 us 级延时。
3. **寄生供电模式下温度转换失败**：多个 DS18B20 同时进行温度转换时，寄生供电模式下总线电流不足。需要在转换期间由 MCU 将数据线强拉高（MOSFET 驱动）。
4. **多设备时跳过 ROM 搜索**：总线上有多个设备时，不能使用 Skip ROM（0xCC）命令，必须先执行 ROM Search 找到每个设备的 64 位 ID，再逐一操作。
5. **总线长度过长**：1-Wire 总线超过 10-20m 时信号质量下降明显，需要增加上拉电流或使用 1-Wire 总线驱动器。

## 调试方法

- **示波器看时序**：抓取 DQ 波形，检查复位脉冲（480us 低电平）和存在脉冲（60us 低电平）是否正确。
- **单设备测试**：先只接一个 DS18B20，使用 Skip ROM 命令读取温度，确认基本通信正常后再接多个设备。
- **ROM ID 读取**：执行 Read ROM（0x33）命令读取 64 位 ID，确认设备是否响应。ID 的 CRC 校验可以验证数据正确性。
- **逻辑分析仪解码**：支持 1-Wire 解码的逻辑分析仪可以直接显示命令和数据，大大简化调试。

## 面试问题

**Q1：1-Wire 的 ROM 命令有哪些？各有什么作用？**

A：主要有：1）Read ROM（0x33）：读取单个设备的 64 位 ROM ID。2）Match ROM（0x55）：指定一个设备进行后续操作。3）Skip ROM（0xCC）：跳过 ROM 匹配，用于单设备或广播。4）Search ROM（0xF0）：搜索总线上所有设备的 ROM ID。5）Alarm Search（0xEC）：搜索有报警条件的设备。

**Q2：什么是寄生供电？有什么优缺点？**

A：寄生供电是 1-Wire 设备从数据线获取电能的方式。设备内部有电容，在数据线高电平时充电，低电平时用电容能量通信。优点：布线简单，只需一根数据线和地线。缺点：供电能力有限，多个设备同时操作（如温度转换）时可能电流不足，需要 MCU 在特定时段强拉高数据线。

**Q3：如何在一根 1-Wire 总线上找到所有设备的 ROM ID？**

A：使用 Search ROM 算法。MCU 发送 Search ROM 命令，然后逐位读取：每个 bit 位置，设备会先发原码再发反码。如果读到 00 表示该位置有设备 ID 为 0 和 1 的两种设备，MCU 在该位置选择一个方向继续搜索；11 表示无设备。通过树形遍历算法，可以找到总线上所有设备的完整 64 位 ID。

## 相关链接

- [I2C](i2c.md) - 另一种低速多设备总线
- [通信协议总览](index.md)
