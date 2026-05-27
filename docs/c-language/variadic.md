# 可变参数函数

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：可变参数函数让你能接收不定数量的参数——printf就是最典型的例子，它在嵌入式调试日志和通用接口设计中无处不在。

## 它解决什么问题？

在嵌入式开发中，经常需要编写接受不定数量参数的函数。最典型的例子是调试日志函数——你希望像printf一样，在日志中输出任意数量和类型的数据。另一个场景是实现通用的配置函数，根据不同的调用场景接受不同数量的参数。

C语言通过<stdarg.h>头文件提供了可变参数机制。它定义了va_list类型和va_start、va_arg、va_end三个宏，让你能够遍历函数接收到的所有参数。printf、sprintf、scanf等标准库函数都是用这个机制实现的。

在嵌入式中，自定义的轻量级日志函数、协议帧构造函数、以及某些驱动API都可能用到可变参数。

## 嵌入式常见场景

**调试日志系统**：实现一个类似printf的调试输出函数，在调试版本中输出详细信息，在发布版本中关闭。可以添加日志级别、时间戳、模块名等前缀。

**协议帧构造**：某些通信协议需要根据命令类型组装不同数量字段的数据帧。可变参数函数可以提供灵活的接口。

**通用配置接口**：驱动程序的初始化函数可能有多种配置选项，使用可变参数可以让调用者只传入需要的配置项。

## 最小代码示例

```c
#include <stdint.h>
#include <stdio.h>
#include <stdarg.h>
#include <string.h>

// 1. 简单的可变参数求和函数
int32_t sum(int count, ...) {
    va_list args;
    va_start(args, count);  // 从 count 之后开始遍历

    int32_t total = 0;
    for (int i = 0; i < count; i++) {
        total += va_arg(args, int32_t);  // 取出下一个 int32_t 参数
    }

    va_end(args);  // 清理
    return total;
}

// 2. 自定义日志函数
typedef enum {
    LOG_DEBUG = 0,
    LOG_INFO,
    LOG_WARN,
    LOG_ERROR,
} LogLevel_t;

static LogLevel_t g_log_level = LOG_DEBUG;

const char *level_str(LogLevel_t level) {
    switch (level) {
        case LOG_DEBUG: return "DBG";
        case LOG_INFO:  return "INF";
        case LOG_WARN:  return "WRN";
        case LOG_ERROR: return "ERR";
        default:        return "???";
    }
}

void log_message(LogLevel_t level, const char *fmt, ...) {
    if (level < g_log_level) return;  // 低于阈值，不输出

    // 打印前缀
    printf("[%s] ", level_str(level));

    // 传递可变参数给 vprintf
    va_list args;
    va_start(args, fmt);
    vprintf(fmt, args);  // vprintf 接受 va_list
    va_end(args);

    printf("\n");
}

// 3. 将格式化字符串写入缓冲区
uint32_t format_to_buf(char *buf, uint32_t buf_size, const char *fmt, ...) {
    va_list args;
    va_start(args, fmt);
    int len = vsnprintf(buf, buf_size, fmt, args);  // vsnprintf 接受 va_list
    va_end(args);
    return (uint32_t)len;
}

int main(void) {
    // 测试求和
    int32_t result = sum(4, 10, 20, 30, 40);
    printf("sum(10,20,30,40) = %ld\n", (long)result);

    // 测试日志
    log_message(LOG_INFO, "System started, version %d.%d", 1, 2);
    log_message(LOG_WARN, "Battery low: %d%%", 15);
    log_message(LOG_ERROR, "Sensor timeout after %d ms", 500);
    log_message(LOG_DEBUG, "This won't show if level > DEBUG");

    // 测试格式化到缓冲区
    char buf[128];
    format_to_buf(buf, sizeof(buf), "ADC: ch%d=%u, ch%d=%u", 0, 1023, 1, 512);
    printf("Buffer: %s\n", buf);

    // 切换日志级别
    g_log_level = LOG_WARN;
    log_message(LOG_DEBUG, "Hidden");
    log_message(LOG_INFO, "Also hidden");
    log_message(LOG_WARN, "This shows");

    return 0;
}
```

## 常见错误

1. **缺少参数数量或类型信息**：可变参数函数无法自动知道参数的数量和类型。通常需要通过格式字符串（如printf的"%d"）或显式的数量参数来传递这个信息。如果调用者传入的参数与格式字符串不匹配，会导致未定义行为。

2. **忘记va_end**：每个va_start必须有对应的va_end。忘记调用va_end可能导致资源泄漏或栈损坏。虽然在某些平台上va_end是空操作，但为了可移植性必须调用。

3. **va_arg类型不匹配**：`va_arg(args, int)` 但实际传入的是float，这是未定义行为。在嵌入式中，float和int的大小和表示方式完全不同，类型不匹配会读到垃圾数据。

4. **默认参数提升**：C语言的可变参数中，float会被自动提升为double，char/short会被提升为int。使用va_arg时需要使用提升后的类型（double而非float，int而非char）。

5. **可变参数中传递结构体**：虽然技术上可行，但某些平台上结构体通过可变参数传递的行为是未定义的。应传递结构体指针而非结构体本身。

## 调试方法

- 使用格式化字符串编译器检查（GCC的`__attribute__((format(printf, ...)))`）在编译时捕获格式字符串与参数的不匹配
- 在自定义日志函数中添加参数个数的运行时检查
- 使用AddressSanitizer或类似的内存检测工具捕获越界访问
- 对于vprintf/vsnprintf等函数，确保缓冲区足够大，避免截断

## 面试问题

**Q: va_start、va_arg、va_end是如何工作的？**

A: va_start(args, last_fixed)初始化va_list，使其指向第一个可变参数（last_fixed之后的参数）。va_arg(args, type)返回当前参数的值并将指针移动到下一个参数。va_end(args)清理va_list。底层实现通常是通过栈指针或寄存器保存区域的指针移动来遍历参数。

**Q: 为什么printf能知道参数的数量和类型？**

A: printf通过格式字符串（第一个参数）来推断后续参数的数量和类型。%d表示一个int，%s表示一个char*，以此类推。这就是为什么格式字符串与实际参数不匹配会导致未定义行为——printf会按照格式字符串的指示来解释参数，如果类型不对，解释出来的值就是错误的。

**Q: 嵌入式中如何实现轻量级的日志函数？**

A: 实现方式：(1) 使用可变参数接受不定数量的参数；(2) 使用vprintf或vsnprintf将格式化内容输出到UART或缓冲区；(3) 通过编译时宏或运行时变量控制日志级别；(4) 在发布版本中，使用空宏替换日志调用，消除所有日志代码的开销。关键技巧是使用`##__VA_ARGS__`（GCC扩展）处理零个可变参数的情况。

## 相关链接

- [函数指针与回调](function-pointers.md) — 函数指针与可变参数的结合
- [预处理器与宏](preprocessor.md) — 调试宏中的可变参数
- [数组与字符串](arrays-strings.md) — 字符串格式化与缓冲区
