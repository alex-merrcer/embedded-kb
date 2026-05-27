# 启动失败排查

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：芯片上电后跑不起来，90% 的原因出在电源、时钟、复位这三个最基本的东西上。

## 它解决什么问题？

启动失败是嵌入式开发中最令人沮丧的问题之一——你写好了代码，焊好了电路板，满怀期待地上电，然后什么都没发生。LED 不亮，串口没输出，调试器连不上。这种情况下，问题可能出在硬件层面（电源、时钟、复位），也可能出在软件层面（启动文件、链接脚本、初始化顺序）。

系统化的启动失败排查方法能帮助工程师快速区分硬件问题和软件问题。核心思路是：先确认芯片在物理层面是否正常工作（供电、时钟、复位），再检查软件层面（Flash 内容、启动模式、看门狗）。很多新手工程师拿到不工作的板子就去查代码，实际上应该先用万用表量电源。

启动过程本身是一个严格的时序链：上电 -> 复位释放 -> 读取 MSP 初始值 -> 读取 Reset_Handler 地址 -> 跳转到 Reset_Handler -> 执行 SystemInit -> 执行 main。这个链条中任何一环断裂都会导致启动失败。

## 嵌入式常见场景

- **新板首次上电**：PCB 刚从工厂拿回来，上电后完全没有反应。
- **修改代码后不启动**：烧录新固件后芯片不再响应，可能是代码修改导致了 HardFault 循环。
- **偶发性启动失败**：有时候能正常启动，有时候不行，通常与电源上电时序或晶振起振条件有关。

## 最小代码示例

```c
/*
 * 启动流程检查点（在 SystemInit 和 main 之间添加）
 * 用于确认启动流程执行到了哪一步
 */
#include "stm32f1xx_hal.h"

/* 在 Reset_Handler 中调用 SystemInit 之前，先点亮一个 LED
 * 这样即使 main 没有执行到，也能确认芯片在运行
 */
void early_startup_check(void) {
    /* 使能 GPIOA 时钟（STM32F1 复位后 GPIOA 时钟默认开启） */
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;

    /* 配置 PA5 为推挽输出 */
    GPIOA->CRL &= ~(0xF << 20);
    GPIOA->CRL |=  (0x3 << 20);

    /* 点亮 LED - 如果这个灯亮了，说明至少执行到了这里 */
    GPIOA->BSRR = GPIO_BSRR_BS5;
}

/* 在 main 中检查启动原因 */
void check_reset_reason(void) {
    if (__HAL_RCC_GET_FLAG(RCC_FLAG_PORRST)) {
        printf("Power-on reset\n");
    } else if (__HAL_RCC_GET_FLAG(RCC_FLAG_SFTRST)) {
        printf("Software reset\n");
    } else if (__HAL_RCC_GET_FLAG(RCC_FLAG_IWDGRST)) {
        printf("Independent watchdog reset\n");
    } else if (__HAL_RCC_GET_FLAG(RCC_FLAG_WWDGRST)) {
        printf("Window watchdog reset\n");
    }
    __HAL_RCC_CLEAR_RESET_FLAGS();
}
```

## 常见错误

1. **BOOT 引脚配置错误**：BOOT0 为高电平时芯片进入系统 bootloader 而非用户程序。确认 BOOT0 接低电平（或通过电阻下拉）。
2. **晶振不起振**：外部高速晶振（HSE）负载电容不匹配，或者晶振本身不良。可以用示波器探头测量晶振引脚确认是否起振。
3. **电源纹波过大**：LDO 输出不稳或去耦电容缺失，导致芯片反复复位。用示波器测量 VDD 引脚电压。
4. **复位引脚被意外拉低**：复位引脚（NRST）被外部电路拉低，或者上电复位电路的 RC 时间常数过大。
5. **Flash 内容被擦除**：读保护级别设置过高，或者 Flash 编程失败导致内容为空。

## 调试方法

**硬件排查清单：**

| 检查项 | 工具 | 正常值 |
|--------|------|--------|
| VDD 电压 | 万用表 | 根据芯片要求，如 3.3V +/-5% |
| VDDA 电压 | 万用表 | 与 VDD 相同或略高 |
| NRST 引脚 | 万用表 | 上电后为高电平 |
| BOOT0 引脚 | 万用表 | 低电平（正常启动） |
| HSE 晶振 | 示波器 | 正弦波，频率正确 |
| SWD 连接 | 调试探针 | 能读取芯片 ID |

**软件排查流程：**

```bash
# 1. 尝试连接调试器（确认芯片是否响应）
st-info --probe

# 2. 如果连接成功，读取 Flash 内容确认是否被擦除
st-flash read /tmp/flash_dump.bin 0x08000000 0x1000
hexdump -C /tmp/flash_dump.bin | head -20

# 3. 如果 Flash 为空，重新烧录
st-flash write firmware.bin 0x08000000

# 4. 如果调试器连不上，尝试解锁芯片
st-flash erase
```

**启动模式引脚检查（以 STM32 为例）：**

```
BOOT1=X  BOOT0=0  -> 从 Flash 启动（正常模式）
BOOT1=0  BOOT0=1  -> 从系统 bootloader 启动
BOOT1=1  BOOT0=1  -> 从 SRAM 启动
```

## 面试问题

1. **新设计的电路板上电后芯片完全没有反应，你的排查步骤是什么？**
   参考答案：首先用万用表测量 VDD 和 VDDA 电压是否正常；然后检查 NRST 引脚电平（应该为高）；接着检查 BOOT0 引脚（应该为低）；再用示波器检查晶振是否起振；最后尝试连接调试器。如果调试器也连不上，重点检查焊接质量和电源完整性。

2. **程序烧录后不运行，但调试器单步执行正常，可能是什么原因？**
   参看答案：可能是看门狗（IWDG/WWDG）在运行模式下不断复位芯片；也可能是低功耗模式配置错误导致芯片进入了 sleep/stop 模式；或者是中断向量表偏移设置错误（VTOR）。用调试器暂停后查看 PC 值和 RCC_CSR 寄存器（复位标志）可以缩小范围。

3. **如何区分是软件问题还是硬件问题导致的启动失败？**
   参考答案：最直接的方法是用调试器连接芯片。如果调试器能正常连接并读取芯片 ID，说明硬件基本正常（供电、时钟、复位都没问题），问题大概率在软件层面。如果调试器连不上，先排除硬件问题。另一个方法是烧录一个最简单的程序（只翻转 GPIO），如果能正常运行，说明硬件没问题。

## 相关链接

- [HardFault 定位](hardfault.md)
- [JTAG/SWD 调试](jtag-swd.md)
- [功耗调试](power-debug.md)
- [调试手册总览](index.md)
