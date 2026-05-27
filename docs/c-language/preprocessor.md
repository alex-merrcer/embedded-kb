# 预处理器与宏

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：预处理器在编译之前对代码进行文本替换和条件编译，是嵌入式中实现跨平台适配、调试开关和寄存器定义的核心工具。

## 它解决什么问题？

嵌入式代码通常需要在多种硬件平台、多种编译器、多种配置下工作。同一个项目可能需要支持不同的MCU型号（如STM32F1和STM32F4），不同的开发阶段（调试版和发布版），不同的功能配置（带LCD和不带LCD）。预处理器的条件编译功能可以在编译时根据宏定义选择性地包含或排除代码，实现一套代码适配多种配置。

宏（Macro）是预处理器最常用的功能。在嵌入式中，宏广泛用于：定义寄存器地址和位掩码、定义常量值、实现简单的代码生成、以及编写调试日志宏（可以在发布版本中一键关闭所有调试输出）。

头文件包含保护（Include Guards）是防止头文件被重复包含的标准做法，是每个嵌入式项目必备的预处理技巧。

## 嵌入式常见场景

**硬件平台适配**：不同的MCU有不同的外设地址和寄存器布局。通过条件编译（`#ifdef STM32F4xx`），同一份驱动代码可以适配不同的芯片型号。

**调试/发布版本切换**：调试版本启用详细日志输出，发布版本关闭所有日志以提高性能和减小代码体积。使用宏定义开关可以一键切换。

**寄存器地址定义**：使用宏定义寄存器地址、位偏移和掩码，是嵌入式开发中最常见的宏使用场景。

## 最小代码示例

```c
#include <stdint.h>
#include <stdio.h>

// ===== 1. Include Guards =====
// my_driver.h
#ifndef MY_DRIVER_H
#define MY_DRIVER_H

// 头文件内容...

#endif /* MY_DRIVER_H */

// ===== 2. 条件编译 =====
#define DEBUG_MODE 1
#define USE_SENSOR_B 0

void system_init(void) {
#if DEBUG_MODE
    printf("[DEBUG] System initializing...\n");
#endif

#if USE_SENSOR_B
    printf("Using Sensor B\n");
#else
    printf("Using Sensor A\n");
#endif

    // 平台适配
#if defined(STM32F4xx)
    printf("Platform: STM32F4\n");
#elif defined(STM32F1xx)
    printf("Platform: STM32F1\n");
#else
    printf("Platform: Unknown\n");
#endif
}

// ===== 3. 宏定义常量和寄存器 =====
#define SYSCLK_FREQ_HZ    72000000UL
#define UART_BAUD_RATE     115200U
#define GPIO_PIN_5         (1U << 5)
#define GPIO_PIN_MASK(pin) (1U << (pin))

// ===== 4. 调试宏 =====
#if DEBUG_MODE
    #define LOG_INFO(fmt, ...)  printf("[INFO] " fmt "\n", ##__VA_ARGS__)
    #define LOG_ERR(fmt, ...)   printf("[ERROR] " fmt "\n", ##__VA_ARGS__)
#else
    #define LOG_INFO(fmt, ...)  ((void)0)
    #define LOG_ERR(fmt, ...)   ((void)0)
#endif

// ===== 5. 常用工具宏 =====
#define ARRAY_SIZE(arr)     (sizeof(arr) / sizeof((arr)[0]))
#define MIN(a, b)           ((a) < (b) ? (a) : (b))
#define MAX(a, b)           ((a) > (b) ? (a) : (b))
#define UNUSED(x)           ((void)(x))

int main(void) {
    system_init();

    // 宏常量使用
    printf("SYSCLK: %lu Hz\n", (unsigned long)SYSCLK_FREQ_HZ);
    printf("GPIO PIN5 mask: 0x%02X\n", GPIO_PIN_5);
    printf("GPIO PIN3 mask: 0x%02X\n", GPIO_PIN_MASK(3));

    // 调试宏
    LOG_INFO("System started, version %d", 1);
    LOG_ERR("Sensor read failed, code %d", -1);

    // 工具宏
    uint16_t data[10];
    printf("Array size: %zu\n", ARRAY_SIZE(data));
    printf("MIN(3,7) = %d\n", MIN(3, 7));

    // UNUSED 消除未使用变量警告
    uint32_t reserved = 0;
    UNUSED(reserved);

    return 0;
}
```

## 常见错误

1. **宏参数不加括号**：`#define SQUARE(x) x * x` 当调用`SQUARE(1+2)`时展开为`1+2 * 1+2 = 1+2+4 = 7`而非期望的9。正确写法是`#define SQUARE(x) ((x) * (x))`。所有宏参数和整个表达式都应该用括号包裹。

2. **宏的多次求值问题**：`#define MAX(a, b) ((a) > (b) ? (a) : (b))` 如果调用`MAX(x++, y++)`，其中一个操作数可能被求值两次，导致副作用被执行两次。对于有副作用的表达式，使用内联函数替代宏。

3. **宏定义末尾加分号**：`#define LED_ON(); GPIO->ODR |= (1<<5);` 当在if语句中使用时，分号会导致语法错误。宏定义不应该以分号结尾。

4. **缺少Include Guards**：头文件没有#ifndef/#define/#endif保护，被多个源文件包含时会导致重复定义错误。这是嵌入式项目中最常见的编译错误之一。

5. **宏调试信息中泄露敏感信息**：在发布版本中如果没有正确关闭调试宏，调试输出可能包含内部信息。使用`#ifdef DEBUG`确保发布版本不包含调试代码。

## 调试方法

- 使用`gcc -E`（或对应编译器的预处理选项）查看宏展开后的代码，确认展开结果是否正确
- 对于复杂的宏，先在小测试用例中验证展开结果
- 使用`#pragma message`或`#warning`在编译时输出宏的值或提示信息
- 使用静态分析工具检查宏定义中的常见问题（如多次求值、缺少括号）

## 面试问题

**Q: 宏和内联函数（inline function）有什么区别？各自适用场景？**

A: 宏是编译前的文本替换，没有类型检查，可能有多次求值和优先级问题；内联函数是编译器处理的，有完整的类型检查，行为与普通函数一致但会被内联展开。嵌入式中，简单的常量定义和位掩码用宏，有参数的代码片段优先用内联函数。但在需要字符串拼接（##）或条件编译的场景中，宏是唯一选择。

**Q: #include <file.h> 和 #include "file.h" 有什么区别？**

A: 尖括号形式先在系统/编译器的包含路径中搜索，双引号形式先在当前源文件所在目录中搜索，找不到再按尖括号方式搜索。嵌入式项目中，标准库头文件用尖括号，项目自定义头文件用双引号。

**Q: 如何用宏实现编译时断言（Static Assert）？**

A: C11提供了_Static_assert关键字。在C11之前，可以利用数组大小不能为负数的特性实现：`#define STATIC_ASSERT(cond, msg) typedef char static_assert_##msg[(cond)?1:-1]`。如果条件为false，数组大小为-1，编译时报错。嵌入式中常用于验证类型的大小或结构体的布局。

## 相关链接

- [数据类型与大小](data-types.md) — 宏定义中使用的类型信息
- [位操作](bit-manipulation.md) — 位掩码宏的定义
- [链接脚本入门](linker-script.md) — 链接脚本中也使用预处理指令
- [volatile与const](volatile-const.md) — 寄存器宏中的volatile
