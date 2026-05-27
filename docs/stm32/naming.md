# STM32 命名与选型

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：STM32 的型号编码包含了家族、内核、性能等级、引脚数、Flash 大小和封装信息，读懂命名规则就能快速选型。

## 它解决什么问题？

面对 STM32 数百个型号，工程师需要快速找到满足项目需求的芯片。比如项目需要 64KB Flash、48 引脚、支持 CAN 总线，如果逐个翻 datasheet 将非常低效。掌握命名规则后，只需看型号就能判断芯片是否基本符合需求，大幅缩短选型时间。

此外，在阅读别人的代码或参考设计时，看到 "STM32F103C8T6" 就能立刻知道这是一颗 Cortex-M3 内核、主频 72MHz、64KB Flash、48 引脚的 LQFP 封装芯片，有助于理解硬件约束和代码兼容性。

## 命名规则详解

以 **STM32F103C8T6** 为例：

| 字段 | 含义 | 示例 |
|------|------|------|
| STM32 | 产品家族 | STM32 32位MCU |
| F | 产品类型 | F=基础型, L=低功耗, H=高性能, W=无线 |
| 1 | 内核代号 | 1=Cortex-M3, 4=Cortex-M4F, 7=Cortex-M7 |
| 03 | 功能等级 | 数字越大功能越丰富 |
| C | 引脚数 | F=20, G=28, K=32, T=36, C=48/49, U=63, R=64/66, V=100, Z=144, I=176 |
| 8 | Flash 大小 | 4=16KB, 6=32KB, 8=64KB, B=128KB, C=256KB, D=384KB, E=512KB, F=768KB, G=1024KB |
| T | 封装 | H=BGA, U=QFN, T=LQFP, L=CSP |
| 6 | 温度范围 | 6=-40~85C(工业级), 7=-40~105C(扩展工业级) |

## 嵌入式常见场景

- **教学与原型验证**：选择 STM32F103C8T6（"蓝丸"开发板），成本低、资料多、社区活跃。
- **量产选型**：在原型验证完成后，根据实际资源使用情况降级到更小封装或更低 Flash 容量的型号以降低成本。
- **引脚不够用时**：从 48 引脚（C）升级到 64 引脚（R）或 100 引脚（V），注意同一 PCB 封装是否兼容。

## 常见选型对比

| 对比项 | STM32F103C8T6 | STM32F103RCT6 | STM32F407VET6 |
|--------|---------------|---------------|---------------|
| 内核 | Cortex-M3 | Cortex-M3 | Cortex-M4F |
| 主频 | 72 MHz | 72 MHz | 168 MHz |
| Flash | 64 KB | 256 KB | 512 KB |
| SRAM | 20 KB | 48 KB | 192 KB |
| GPIO | 37 | 51 | 82 |
| ADC | 2x 12bit | 3x 12bit | 3x 12bit |
| 定时器 | 4 | 8 | 14 |
| UART | 3 | 5 | 6 |
| CAN | 1 | 1 | 2 |
| USB | 无 | USB FS | USB FS+HS |
| FPU | 无 | 无 | 有 |

> 以上数据需要 datasheet 验证，不同批次可能存在差异。

## 最小代码示例

```c
// 读取芯片 ID，用于区分不同型号
#include "stm32f1xx_hal.h"

void print_chip_info(void)
{
    // 唯一设备 ID（96 位），不同系列地址不同，需要 datasheet 验证
    uint32_t *uid = (uint32_t *)0x1FFFF7E8; // STM32F1 的 UID 基地址
    printf("UID: %08X-%08X-%08X\r\n", uid[0], uid[1], uid[2]);

    // Flash 大小寄存器
    uint16_t flash_size = *(uint16_t *)0x1FFFF7E0; // STM32F1 的 Flash 大小地址
    printf("Flash Size: %d KB\r\n", flash_size);
}
```

## 常见错误

1. **只看型号不看 datasheet**：同一系列不同型号的外设数量和引脚映射可能不同，必须确认具体型号的数据手册。
2. **引脚数选错**：C 封装（48 引脚）和 R 封装（64 引脚）虽然功能类似，但可用 GPIO 数量差异大，容易在后期发现引脚不够。
3. **Flash 容量估算不足**：加入 RTOS、GUI 库或 FatFS 后，Flash 消耗远超裸机程序，建议预留 30% 余量。
4. **忽略温度范围**：工业现场必须选择 -40~85C 或更高温度等级的型号，商业级芯片在极端温度下会失效。
5. **封装与焊接能力不匹配**：LQFP 可以手工焊接，BGA 和 CSP 需要回流焊设备。

## 调试方法

- **确认芯片型号**：读取 DBGMCU_IDCODE 寄存器（地址需要 datasheet 验证），可以获取 DEV_ID 和 REV_ID。
- **Flash 大小验证**：读取 Flash size register（0x1FFFF7E0 for F1, 需要 datasheet 验证），与选型表对比。
- **引脚映射检查**：使用 STM32CubeMX 的引脚视图，确认目标外设在该型号上是否可用。
- **资源评估**：编译后查看 .map 文件中的 Flash 和 SRAM 使用量，确认是否在芯片容量范围内。

## 面试问题

**Q1：STM32F103C8T6 和 STM32F103CBT6 有什么区别？**

两者都是 STM32F1 系列、Cortex-M3 内核、48 引脚 LQFP 封装、工业温度范围。区别在于 Flash 容量：C8T6 是 64KB，CBT6 是 128KB。引脚完全兼容，可以直接替换。选型时需要根据代码量决定，如果 Flash 使用超过 80% 建议升级到 CB。

**Q2：如何从型号判断 STM32 有没有 FPU（浮点单元）？**

一般规则：F3、F4、F7、H7、G4、L4、L5 等带 Cortex-M4F 或 M7 内核的系列有硬件 FPU。F1、F0、L0、L1 等 Cortex-M3/M0 内核的系列没有 FPU，浮点运算会用软件模拟，性能差很多。面试时可以从型号第二位数字判断：4、7 开头通常有 FPU。

**Q3：项目初期如何快速选型？**

建议流程：(1) 确定外设需求（需要几个 UART、SPI、CAN 等）；(2) 确定 GPIO 数量和特殊引脚（如 USB D+/D-）；(3) 估算 Flash 和 SRAM 需求；(4) 确定性能需求（主频、是否有 FPU）；(5) 用 STM32CubeMX 的芯片选择器筛选；(6) 确认供货和价格。

## 相关链接

- [STM32 总览](index.md)
- [GPIO](gpio.md)
- [系统时钟 RCC](rcc-clock.md)
