# GPIO

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：GPIO 是 MCU 与外部世界交互的最基本接口，通过配置引脚模式（输入/输出/复用/模拟）实现数字信号的读写。

## 它解决什么问题？

嵌入式系统需要与外部硬件交互：读取按键状态、点亮 LED、控制继电器、与传感器通信。GPIO（General Purpose Input/Output）就是 MCU 上最基础的可编程引脚，每个引脚都可以独立配置为输入或输出，通过软件控制高低电平或读取外部信号。

STM32 的 GPIO 比传统 8 位单片机更灵活：每个引脚都可以配置为多种模式（推挽输出、开漏输出、上拉输入、浮空输入、复用功能、模拟模式），并且可以通过寄存器选择具体的复用功能（如将 PA9 配置为 USART1_TX）。这种灵活性使得 PCB 布线更加自由，但也增加了配置的复杂度。

## GPIO 的八种模式

| 模式 | 方向 | 说明 | 典型用途 |
|------|------|------|----------|
| 浮空输入 (Floating) | 输入 | 无上下拉，电平由外部决定 | 外部已有上/下拉的信号 |
| 上拉输入 (Pull-Up) | 输入 | 内部上拉，无信号时为高 | 按键检测（低有效） |
| 下拉输入 (Pull-Down) | 输入 | 内部下拉，无信号时为低 | 按键检测（高有效） |
| 模拟输入 (Analog) | 输入 | 连接到 ADC，关闭数字输入 | ADC 采样 |
| 推挽输出 (Push-Pull) | 输出 | 可输出高/低电平，驱动能力强 | LED、控制信号 |
| 开漏输出 (Open-Drain) | 输出 | 只能拉低，需外部上拉才能输出高 | I2C 总线、线与逻辑 |
| 复用推挽 (AF Push-Pull) | 输出 | 引脚由外设控制（推挽） | SPI_SCK、UART_TX |
| 复用开漏 (AF Open-Drain) | 输出 | 引脚由外设控制（开漏） | I2C_SCL、I2C_SDA |

## 嵌入式常见场景

- **按键检测**：将 GPIO 配置为上拉输入，按键接地，通过读取引脚电平判断按键状态。需要软件消抖（延时 20ms 后再次读取）。
- **LED 驱动**：将 GPIO 配置为推挽输出，直接驱动 LED（串联限流电阻）。STM32 的 GPIO 灌电流能力通常为 25mA（需要 datasheet 验证）。
- **电平转换**：开漏输出模式配合外部上拉电阻，可以实现不同电压域之间的信号连接（如 3.3V MCU 与 5V 传感器）。

## 最小代码示例

```c
// STM32F4xx - LED 闪烁 + 按键检测
#include "stm32f4xx_hal.h"

void GPIO_Init_LED_Button(void)
{
    __HAL_RCC_GPIOA_RCC_ENABLE();
    __HAL_RCC_GPIOC_RCC_ENABLE();

    // LED: PA5, 推挽输出
    GPIO_InitTypeDef gpio = {0};
    gpio.Pin = GPIO_PIN_5;
    gpio.Mode = GPIO_MODE_OUTPUT_PP;
    gpio.Pull = GPIO_NOPULL;
    gpio.Speed = GPIO_SPEED_FREQ_LOW;
    HAL_GPIO_Init(GPIOA, &gpio);

    // 按键: PC13, 上拉输入
    gpio.Pin = GPIO_PIN_13;
    gpio.Mode = GPIO_MODE_INPUT;
    gpio.Pull = GPIO_PULLUP;
    HAL_GPIO_Init(GPIOC, &gpio);
}

int main(void)
{
    HAL_Init();
    SystemClock_Config();
    GPIO_Init_LED_Button();

    while (1)
    {
        // 按键低电平有效
        if (HAL_GPIO_ReadPin(GPIOC, GPIO_PIN_13) == GPIO_PIN_RESET)
        {
            HAL_Delay(20); // 消抖
            if (HAL_GPIO_ReadPin(GPIOC, GPIO_PIN_13) == GPIO_PIN_RESET)
            {
                HAL_GPIO_TogglePin(GPIOA, GPIO_PIN_5);
                while (HAL_GPIO_ReadPin(GPIOC, GPIO_PIN_13) == GPIO_PIN_RESET);
            }
        }
    }
}
```

## 常见错误

1. **忘记使能 GPIO 时钟**：GPIO 挂在 AHB 总线上，使用前必须调用 `__HAL_RCC_GPIOx_RCC_ENABLE()`，否则配置写入无效。
2. **输出电流超限**：STM32 单个 GPIO 最大输出电流约 25mA（需要 datasheet 验证），直接驱动大功率 LED 或继电器会烧毁引脚，必须通过三极管或 MOS 管驱动。
3. **浮空输入未接外部上拉**：浮空输入模式下引脚悬空时电平不确定，会导致误触发或读取到随机值。
4. **复用功能配置顺序错误**：应先配置 GPIO 模式，再使能外设时钟和配置外设。如果顺序反了，可能出现短暂的引脚冲突。
5. **模拟模式与数字输入混淆**：配置为模拟输入后，读取 IDR 寄存器将始终返回 0，不能再当作数字输入使用。

## 调试方法

- **万用表测量**：最直接的方法，测量引脚电压确认输出电平是否正确（高电平约 3.3V，低电平约 0V）。
- **示波器观察**：观察 GPIO 输出波形，确认时序和频率是否符合预期。
- **STM32CubeMX 引脚视图**：在 CubeMX 中查看引脚映射，确认是否有冲突。
- **寄存器查看**：在调试器中查看 GPIOx->ODR、IDR、MODER、PUPDR 等寄存器，确认配置是否生效。
- **逻辑分析仪**：对于快速翻转的 GPIO，逻辑分析仪比示波器更方便观察时序关系。

## 面试问题

**Q1：推挽输出和开漏输出有什么区别？分别用在什么场景？**

推挽输出可以主动输出高电平和低电平，驱动能力强，适合直接驱动 LED、控制信号等。开漏输出只能主动拉低，输出高电平需要外部上拉电阻，优点是可以实现线与（多个开漏输出并联，任一拉低则总线为低），适合 I2C 等多设备共享总线的场景。开漏输出还可以实现电平转换（上拉到不同电压）。

**Q2：GPIO 的速度等级（2MHz/25MHz/50MHz/100MHz）是什么意思？**

速度等级控制的是 GPIO 输出驱动器的压摆率（slew rate），即电平跳变的速度。速度越高，上升/下降沿越陡峭，但 EMI（电磁干扰）也越强。一般原则：低速信号用低速等级（如 LED 控制用 2MHz），高速信号用高速等级（如 SPI 时钟用 50MHz）。选择能正常工作的最低速度等级，可以减少 EMI 和功耗。

**Q3：STM32 的 GPIO 为什么不能直接驱动继电器？**

继电器线圈需要的电流通常在 50-100mA，远超 STM32 GPIO 的最大驱动能力（约 25mA，需要 datasheet 验证）。此外继电器断开时会产生反向电动势（反向 EMF），可能损坏 MCU。正确做法是使用 NPN 三极管或 N-MOS 管驱动继电器线圈，并在线圈两端并联续流二极管。

## 相关链接

- [STM32 总览](index.md)
- [中断与 NVIC](nvic-interrupts.md)（GPIO 外部中断）
- [系统时钟 RCC](rcc-clock.md)
- [ADC/DAC](adc-dac.md)（GPIO 模拟模式）
