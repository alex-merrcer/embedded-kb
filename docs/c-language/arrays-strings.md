# 数组与字符串

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：数组是嵌入式中最基本的数据组织方式，而C语言的字符串就是以'\0'结尾的字符数组——理解这一点是避免缓冲区溢出的关键。

## 它解决什么问题？

在嵌入式系统中，我们需要存储和处理大量连续数据：传感器采样缓冲区、通信数据包、显示帧缓冲等。数组提供了最直接的方式来组织这些连续数据，它在内存中占据一块连续的区域，通过索引可以高效地访问任意元素。

C语言没有内置的字符串类型。字符串被实现为以空字符'\0'结尾的char数组。这种简单的表示方式既高效又灵活，但也带来了安全隐患——如果忘记添加结尾的'\0'，或者写入超过数组大小的数据，就会发生缓冲区溢出，可能导致程序崩溃或安全漏洞。

在资源受限的嵌入式环境中，数组的使用需要格外小心。一个未受控的字符串操作可能覆盖栈上的关键变量，导致系统行为异常。

## 嵌入式常见场景

**ADC采样缓冲区**：连续采集ADC数据存入数组中，然后进行滤波处理（如滑动平均滤波）。通常使用固定大小的数组作为环形缓冲区，避免动态内存分配。

**UART接收缓冲区**：串口接收到的数据存入uint8_t数组中，当检测到结束符（如'\n'）时，将缓冲区作为完整的消息进行解析。缓冲区大小需要根据协议的最大包长来设计。

**LCD显示缓冲区**：图形显示需要帧缓冲区（Frame Buffer），本质上就是一个二维数组或一维数组配合坐标计算。在嵌入式中，帧缓冲区通常放在特定的内存区域以利用DMA传输。

## 最小代码示例

```c
#include <stdint.h>
#include <stdio.h>
#include <string.h>

#define ADC_BUFFER_SIZE  8
#define UART_BUF_SIZE   64

int main(void) {
    // 1. 数组基础
    uint16_t adc_buffer[ADC_BUFFER_SIZE] = {0};
    for (int i = 0; i < ADC_BUFFER_SIZE; i++) {
        adc_buffer[i] = (uint16_t)(1000 + i * 100);
    }

    // 2. 数组与指针的关系
    uint16_t *p = adc_buffer;  // 数组名退化为指针
    printf("adc_buffer[3] = %u, *(p+3) = %u\n", adc_buffer[3], *(p + 3));

    // 3. 字符串 = 以'\0'结尾的字符数组
    char greeting[] = "Hello";  // 编译器自动添加'\0'，实际占6字节
    char manual[6];
    manual[0] = 'H';
    manual[1] = 'i';
    manual[2] = '\0';  // 必须手动添加！
    printf("greeting: %s, len: %zu\n", greeting, strlen(greeting));
    printf("manual:   %s, len: %zu\n", manual, strlen(manual));

    // 4. 安全的字符串操作
    char uart_buf[UART_BUF_SIZE];
    const char *response = "OK: data received";
    strncpy(uart_buf, response, UART_BUF_SIZE - 1);
    uart_buf[UART_BUF_SIZE - 1] = '\0';  // 确保终止
    printf("uart_buf: %s\n", uart_buf);

    // 5. 二维数组 —— 用于表格或矩阵
    const uint8_t lookup_table[3][4] = {
        {1, 2, 3, 4},
        {5, 6, 7, 8},
        {9, 10, 11, 12}
    };
    printf("lookup_table[1][2] = %u\n", lookup_table[1][2]);

    return 0;
}
```

## 常见错误

1. **缓冲区溢出**：向数组写入超过其大小的数据。这是嵌入式中最危险的bug之一，可能覆盖栈上的返回地址，导致程序跳转到随机地址执行。使用strncpy替代strcpy，使用snprintf替代sprintf。

2. **忘记字符串终止符'\0'**：手动构造字符串时忘记在末尾添加'\0'，导致strlen读取越界、printf打印乱码。使用`char buf[N] = {0}`初始化数组可以避免此类问题。

3. **数组越界访问**：C语言不检查数组边界，`arr[10]`对于大小为10的数组是越界访问，但编译器不会报错。在嵌入式中，越界访问可能读到其他外设的寄存器地址。

4. **字符串字面量修改**：`char *s = "hello"; s[0] = 'H';` 这是未定义行为。字符串字面量通常存储在Flash（只读存储器）中，尝试修改会导致HardFault。应该用`char s[] = "hello";`。

5. **sizeof与strlen混淆**：`char buf[20] = "hi"; sizeof(buf)` 是20，`strlen(buf)` 是2。sizeof返回数组的分配大小，strlen返回字符串的实际长度（不含'\0'）。

## 调试方法

- 在调试器中查看数组的内存内容，确认数据布局是否正确
- 使用`memset(array, 0xAA, sizeof(array))`填充未使用内存，便于在Memory窗口中识别越界写入
- 对字符串操作后立即打印strlen的结果，确认长度是否符合预期
- 使用`-Warray-bounds`编译选项开启数组越界警告
- 在关键数组前后放置哨兵值（guard value），运行时检查哨兵值是否被破坏

## 面试问题

**Q: char *s = "hello" 和 char s[] = "hello" 有什么区别？**

A: 前者s是一个指针，指向位于只读段（.rodata）的字符串字面量，修改它会导致未定义行为。后者s是一个在栈上（或全局区）分配的数组，内容从字符串字面量复制而来，可以安全修改。

**Q: 如何安全地处理嵌入式中的UART接收缓冲区？**

A: 使用固定大小的数组作为接收缓冲区，配合索引或指针追踪写入位置。每次写入前检查是否还有剩余空间。使用DMA配合环形缓冲区可以减少CPU负担。对于字符串处理，始终使用带长度限制的函数（strncpy、snprintf），并在操作后确保'\0'终止。

**Q: 为什么嵌入式中不建议使用动态分配的数组（malloc）？**

A: 动态分配有三个问题：(1) 堆空间有限，分配可能失败；(2) 内存碎片化，长时间运行后可能无法分配连续大块；(3) 分配和释放的时间不确定，不适合实时系统。嵌入式中通常使用静态分配的固定大小数组。

## 相关链接

- [指针](pointers.md) — 数组与指针的关系
- [内存模型与段](memory-model.md) — 数组在内存中的存储位置
- [结构体与联合体](structs-unions.md) — 结构体中的数组成员
