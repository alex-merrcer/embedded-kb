# C 语言面试

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：嵌入式 C 语言面试重点考察对硬件相关关键字、内存布局和底层操作的理解深度。

## 它解决什么问题？

C 语言是嵌入式开发的基石。与应用层 C/C++ 不同，嵌入式 C 需要直接操作硬件寄存器、管理有限内存、处理中断并发。面试官通过 C 语言题目考察候选人是否真正理解"代码如何映射到硬件"。

嵌入式 C 的核心挑战在于：编译器优化可能重排或消除你以为一定会执行的代码；内存布局直接影响程序能否正常运行；指针和位操作的误用是最常见的 Bug 来源。这些问题在桌面应用开发中很少暴露，但在资源受限的嵌入式系统中会直接导致系统崩溃。

掌握嵌入式 C 不仅需要知道语法规则，更需要理解编译器行为、CPU 架构和硬件约束。这才是面试官真正想考察的能力。

## 嵌入式常见场景

1. **寄存器访问**：通过 volatile 指针读写外设寄存器，确保编译器不会优化掉必要的读写操作
2. **内存映射**：理解结构体如何映射到硬件寄存器组，利用对齐规则确保字段与寄存器地址一一对应
3. **中断共享变量**：在中断和主循环之间传递数据时，正确使用 volatile 和内存屏障

## 最小代码示例

```c
#include <stdint.h>

// volatile: 告诉编译器不要优化对此变量的读写
volatile uint32_t *const UART_DR = (uint32_t *)0x40011004;

// const: 指针本身不可变，指向的寄存器地址固定
void uart_send(uint8_t data) {
    *UART_DR = data;  // 每次都会真正写入硬件
}

// static: 限制作用域在本文件内
static uint32_t rx_buffer[64];

// 结构体对齐示例
struct __attribute__((packed)) SensorData {
    uint8_t  status;    // offset 0
    uint16_t value;     // offset 1 (packed, 无填充)
    uint32_t timestamp; // offset 3
};

// 位操作：配置 GPIO 寄存器
#define GPIO_MODER   (*(volatile uint32_t *)0x48000000)
#define SET_PIN_MODE(pin, mode) do { \
    GPIO_MODER &= ~(0x3 << ((pin) * 2)); \
    GPIO_MODER |= ((mode) << ((pin) * 2)); \
} while(0)
```

## 常见错误

1. **忘记 volatile**：读取硬件寄存器或中断共享变量时未加 volatile，编译器优化后只读一次，导致值不更新
2. **sizeof 陷阱**：对指针使用 sizeof 得到的是指针大小（4 或 8 字节），而不是数组大小
3. **结构体对齐浪费**：未考虑成员排列顺序导致大量 padding，浪费宝贵的 RAM
4. **const 位置混淆**：`const int *p` 和 `int *const p` 含义完全不同，前者限制数据，后者限制指针
5. **位操作越界**：移位量超过类型宽度是未定义行为，如 `1 << 32` 在 32 位系统上

## 调试方法

- 使用 `sizeof` 打印结构体大小和成员偏移，验证对齐是否符合预期
- 通过反汇编（`objdump -d`）检查 volatile 变量是否每次都真正读写
- 使用 `-Wall -Wextra` 编译选项，让编译器警告常见的指针和类型问题
- 在内存窗口中观察结构体的实际布局，确认 padding 位置

## 面试问题

1. **volatile 关键字的作用是什么？什么场景下必须使用它？请解释编译器如果不加 volatile 会做什么优化。**
   - 考察要点：理解编译器优化、内存映射 IO、中断共享变量

2. **以下结构体在 32 位系统上占多少字节？如何优化？**
   ```c
   struct Example {
       char a;
       int b;
       char c;
       int d;
   };
   ```
   - 考察要点：结构体对齐规则、padding 计算、成员重排优化

3. **`const int *p`、`int *const p` 和 `const int *const p` 有什么区别？在嵌入式中分别用于什么场景？**
   - 考察要点：const 的修饰目标、ROM 数据保护、固定外设地址

## 相关链接

- [嵌入式系统面试](embedded-systems.md) - 内存映射和启动流程
- [调试与排错面试](debugging.md) - HardFault 分析中涉及指针问题
- [volatile/const/static 速记卡](../flashcards/volatile-const-static.md)
