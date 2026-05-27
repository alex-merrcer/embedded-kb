# GPIO LED 闪烁

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：GPIO LED 闪烁是嵌入式的"Hello World"，通过控制 GPIO 引脚电平驱动 LED，是验证硬件和开发环境的第一个程序。

## 它解决什么问题？

GPIO（General Purpose Input/Output，通用输入输出）是嵌入式系统中最基础的外设。通过 GPIO 引脚，MCU 可以控制 LED、读取按键、驱动继电器、与简单外设通信。LED 闪烁程序虽然简单，但它涵盖了嵌入式开发的核心要素：时钟配置、GPIO 初始化、软件延时/定时器、以及"让硬件按预期工作"的完整流程。

GPIO 的操作看似简单，但有很多细节需要注意：推挽输出和开漏输出的区别、输出速度等级的选择、上下拉电阻的配置、以及如何在不影响其他功能的情况下复用引脚。一个好的 GPIO 驱动应该封装这些细节，提供简洁的 API。

LED 闪烁的实现方式有两种：软件延时和定时器中断。软件延时简单但会阻塞 CPU，定时器中断不阻塞但需要配置定时器。在实际项目中，通常使用定时器或 RTOS 任务来实现周期性的 GPIO 操作。

## 嵌入式常见场景

- **硬件验证**：新板子的第一个程序，确认 MCU 能正常运行。
- **状态指示**：用不同闪烁模式表示设备状态（正常运行、故障、待机等）。
- **按键检测**：读取 GPIO 输入判断按键是否按下。

## 最小代码示例

```c
/*
 * GPIO LED 闪烁模板
 * 包含软件延时和定时器两种实现方式
 */
#include "stm32f1xx_hal.h"

/* ========== LED 引脚定义 ========== */
#define LED_PIN       GPIO_PIN_5
#define LED_PORT      GPIOA

/* ========== 基础 GPIO 操作 ========== */

/* LED 初始化 */
void led_init(void) {
    GPIO_InitTypeDef gpio = {0};
    gpio.Pin   = LED_PIN;
    gpio.Mode  = GPIO_MODE_OUTPUT_PP;   /* 推挽输出 */
    gpio.Speed = GPIO_SPEED_FREQ_LOW;   /* 低速（2MHz） */
    HAL_GPIO_Init(LED_PORT, &gpio);
}

/* LED 开/关 */
void led_on(void) {
    HAL_GPIO_WritePin(LED_PORT, LED_PIN, GPIO_PIN_SET);
}

void led_off(void) {
    HAL_GPIO_WritePin(LED_PORT, LED_PIN, GPIO_PIN_RESET);
}

/* LED 翻转 */
void led_toggle(void) {
    HAL_GPIO_TogglePin(LED_PORT, LED_PIN);
}

/* ========== 方式1：软件延时 ========== */
void blink_software_delay(void) {
    led_init();

    while (1) {
        led_toggle();
        HAL_Delay(500);  /* 500ms 延时 */
    }
}

/* ========== 方式2：定时器中断 ========== */
/* 在定时器中断回调中翻转 LED */
void HAL_TIM_PeriodElapsedCallback(TIM_HandleTypeDef *htim) {
    if (htim->Instance == TIM2) {
        led_toggle();
    }
}

void blink_timer_interrupt(void) {
    led_init();

    /* 启动定时器中断（假设 TIM2 已配置为 500ms 周期） */
    HAL_TIM_Base_Start_IT(&htim2);

    while (1) {
        /* CPU 可以做其他事情 */
        /* ... */
    }
}

/* ========== 按键检测 ========== */
#define BTN_PIN   GPIO_PIN_0
#define BTN_PORT  GPIOA

void button_init(void) {
    GPIO_InitTypeDef gpio = {0};
    gpio.Pin  = BTN_PIN;
    gpio.Mode = GPIO_MODE_INPUT;
    gpio.Pull = GPIO_PULLDOWN;  /* 外部下拉，按下为高 */
    HAL_GPIO_Init(BTN_PORT, &gpio);
}

bool button_is_pressed(void) {
    return HAL_GPIO_ReadPin(BTN_PORT, BTN_PIN) == GPIO_PIN_SET;
}

/* 带消抖的按键检测 */
bool button_pressed_debounced(void) {
    if (button_is_pressed()) {
        HAL_Delay(20);  /* 消抖延时 */
        if (button_is_pressed()) {
            while (button_is_pressed());  /* 等待松开 */
            return true;
        }
    }
    return false;
}

/* ========== LED 状态指示 ========== */
typedef enum {
    LED_MODE_OFF,       /* 常灭 */
    LED_MODE_ON,        /* 常亮 */
    LED_MODE_BLINK_SLOW,  /* 慢闪（1Hz） */
    LED_MODE_BLINK_FAST,  /* 快闪（5Hz） */
    LED_MODE_PULSE,     /* 呼吸灯（需要 PWM） */
} led_mode_t;

static led_mode_t current_mode = LED_MODE_OFF;

void led_set_mode(led_mode_t mode) {
    current_mode = mode;
}

/* 在定时器中断中调用（10ms 周期） */
static uint16_t led_timer = 0;
void led_update(void) {
    led_timer++;

    switch (current_mode) {
    case LED_MODE_OFF:
        led_off();
        break;
    case LED_MODE_ON:
        led_on();
        break;
    case LED_MODE_BLINK_SLOW:
        if (led_timer % 100 == 0) led_toggle();  /* 500ms 翻转 */
        break;
    case LED_MODE_BLINK_FAST:
        if (led_timer % 20 == 0) led_toggle();   /* 100ms 翻转 */
        break;
    default:
        break;
    }
}
```

## 常见错误

1. **未使能 GPIO 时钟**：STM32 的 GPIO 端口需要先使能时钟才能使用。忘记使能时钟会导致 GPIO 配置不生效。
2. **推挽/开漏选择错误**：推挽输出可以输出高电平和低电平；开漏输出只能输出低电平，高电平靠外部上拉电阻。LED 驱动通常用推挽。
3. **输出速度等级选择不当**：速度等级影响 GPIO 的翻转速率和 EMI。LED 控制不需要高速，选择低速即可。
4. **GPIO 引脚冲突**：同一个引脚被多个功能复用（如 UART TX 和 GPIO LED），导致功能异常。
5. **按键消抖不当**：机械按键在按下和松开时会产生抖动，不加消抖会导致一次按下被检测为多次。

## 调试方法

**GPIO 输出验证：**

```c
/* 用示波器测量 GPIO 输出波形 */
void gpio_waveform_test(void) {
    led_init();
    while (1) {
        led_toggle();
        /* 测量 GPIO 翻转频率，确认定时器周期正确 */
    }
}
```

**GPIO 配置检查：**

```c
/* 打印 GPIO 配置寄存器 */
void gpio_debug(GPIO_TypeDef *port) {
    printf("CRL  = 0x%08lX\n", port->CRL);
    printf("CRH  = 0x%08lX\n", port->CRH);
    printf("IDR  = 0x%08lX\n", port->IDR);
    printf("ODR  = 0x%08lX\n", port->ODR);
}
```

**电流计算：**

LED 串联限流电阻的阻值计算：R = (Vdd - Vled) / Iled。例如 3.3V 供电、LED 压降 2V、目标电流 10mA：R = (3.3 - 2) / 0.01 = 130Ω，选择 150Ω 标准电阻。

## 面试问题

1. **GPIO 推挽输出和开漏输出有什么区别？**
   参考答案：推挽输出可以主动输出高电平和低电平，驱动能力强，适合直接驱动 LED；开漏输出只能主动拉低，高电平靠外部上拉电阻，适合线与（Wired-AND）场景（如 I2C 总线）和电平转换（上拉到不同电压）。

2. **如何用 GPIO 实现按键消抖？**
   参考答案：硬件消抖：在按键两端并联 100nF 电容，配合上拉/下拉电阻形成 RC 滤波。软件消抖：检测到按键按下后延时 10-20ms，再次确认按键状态；或者使用定时器采样，连续多次采样结果一致才认为状态改变。

3. **STM32 的 GPIO 速度等级有什么影响？**
   参考答案：速度等级（Low/Medium/High/Very High）控制 GPIO 输出驱动器的翻转速率。速度越高，翻转越快，但 EMI 也越强。对于 LED 控制、按键检测等低速应用，选择低速即可；对于 SPI/I2C 等通信接口，需要根据通信速率选择合适的速度等级。

## 相关链接

- [定时器中断](timer-isr.md)
- [代码模板总览](index.md)
