# static关键字

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：static在嵌入式中有两层含义——限制变量/函数的可见范围（链接性），以及让局部变量在函数调用之间保持值（生命周期）。

## 它解决什么问题？

在多人协作的嵌入式项目中，不同模块可能定义同名的全局变量或函数，导致链接时发生命名冲突。static关键字用于全局变量和函数时，将其作用域限制在当前源文件内（内部链接），避免了命名冲突，也实现了信息隐藏——模块的内部实现细节对外部不可见。

当static用于函数内的局部变量时，它改变了变量的生命周期：变量不再在函数返回时销毁，而是在整个程序运行期间保持其值。这在嵌入式中常用于实现计数器、状态保持等功能，避免使用全局变量。

static的这两种用法虽然关键字相同，但含义完全不同：一种控制链接性（对外可见性），另一种控制存储期（生命周期）。

## 嵌入式常见场景

**模块封装**：驱动模块（如UART驱动、SPI驱动）中的内部状态变量和辅助函数使用static修饰，防止外部代码直接访问。只暴露必要的API函数，实现模块的封装和信息隐藏。

**函数内状态保持**：某些函数需要记录被调用的次数或上一次的状态。使用static局部变量可以在函数调用之间保持这些信息，而不需要引入全局变量。

**ISR中的局部持久数据**：中断服务程序中经常需要static变量来累计采样值或记录上一次的处理状态。

## 最小代码示例

```c
#include <stdint.h>
#include <stdio.h>

// static 全局变量 —— 仅本文件可见（内部链接）
static uint32_t s_module_counter = 0;

// 非static 全局变量 —— 其他文件可以通过extern访问（外部链接）
uint32_t g_shared_data = 0;

// static 函数 —— 仅本文件可调用
static void internal_helper(void) {
    s_module_counter++;
    printf("Internal call #%lu\n", (unsigned long)s_module_counter);
}

// 非static 函数 —— 其他文件可调用（外部链接）
void public_api(void) {
    internal_helper();
    printf("Public API called\n");
}

// static 局部变量 —— 值在函数调用之间保持
uint32_t get_unique_id(void) {
    static uint32_t next_id = 1;  // 只初始化一次，之后保持值
    return next_id++;
}

// 对比：非static局部变量 —— 每次调用重新创建
uint32_t get_temp_value(void) {
    uint32_t temp = 0;  // 每次调用都重新初始化
    temp++;
    return temp;  // 永远返回1
}

// 模拟ISR中使用static
static volatile uint16_t s_adc_sum = 0;
static volatile uint8_t  s_adc_count = 0;

void adc_isr_callback(uint16_t new_sample) {
    s_adc_sum += new_sample;
    s_adc_count++;
    if (s_adc_count >= 8) {
        uint16_t average = s_adc_sum / 8;
        printf("ADC average: %u\n", average);
        s_adc_sum = 0;
        s_adc_count = 0;
    }
}

int main(void) {
    public_api();
    public_api();
    public_api();

    // static 局部变量测试
    printf("ID: %lu\n", (unsigned long)get_unique_id());  // 1
    printf("ID: %lu\n", (unsigned long)get_unique_id());  // 2
    printf("ID: %lu\n", (unsigned long)get_unique_id());  // 3

    // 非static 局部变量测试
    printf("Temp: %lu\n", (unsigned long)get_temp_value());  // 1
    printf("Temp: %lu\n", (unsigned long)get_temp_value());  // 1 (每次都重新初始化)

    // ISR回调模拟
    for (uint16_t i = 100; i < 110; i++) {
        adc_isr_callback(i);
    }

    return 0;
}
```

## 常见错误

1. **忘记初始化的时机**：static变量只在程序启动时初始化一次，之后不会再执行初始化。`static int count = 0;` 中的`= 0`只在第一次进入函数时生效。如果在函数中写了`static int count; count = 0;`（赋值而非初始化），则每次调用都会重置。

2. **过度使用static全局变量**：虽然static可以隐藏变量，但如果模块有太多static全局变量，会使模块难以测试（无法从外部设置和检查这些变量的状态）。合理使用static，对外暴露必要的测试接口。

3. **static与volatile的组合遗漏**：在ISR中使用的static变量如果同时被主循环访问，需要同时使用volatile修饰，否则在-O2优化下可能读到缓存值。正确的声明是`static volatile uint32_t flag;`。

4. **在头文件中定义static变量**：如果在头文件中定义static变量，每个包含该头文件的源文件都会有自己独立的副本，而不是共享同一个变量。这通常不是期望的行为。

5. **static函数无法被单元测试调用**：static函数的链接性限制使其无法被外部测试代码直接调用。在需要单元测试的项目中，可以通过包含.c文件或使用函数指针来解决。

## 调试方法

- 在调试器中，static全局变量可以通过文件名限定来查看（如`file.c::variable`）
- static局部变量在Watch窗口中可以看到其值在函数调用之间保持不变
- 使用`nm`或`objdump`工具查看符号的绑定类型（local表示static，global表示非static）
- 检查map文件确认static符号没有被导出到全局符号表

## 面试问题

**Q: static在C语言中有几种用法？各自的作用是什么？**

A: 两种完全不同的用法。(1) 用于全局变量和函数时，将其链接性从外部（external）改为内部（internal），限制在当前源文件内可见，避免命名冲突。(2) 用于局部变量时，将其存储期从自动（automatic，函数返回时销毁）改为静态（static，程序运行期间持续存在），值在函数调用之间保持。

**Q: 为什么嵌入式驱动模块中大量使用static？**

A: 两个主要原因：(1) 信息隐藏——将模块的内部实现细节（如状态变量、辅助函数）用static隐藏，只暴露必要的公共API，降低模块间的耦合度。(2) 避免命名冲突——在大型项目中，多个驱动模块可能有类似的内部函数名，static确保它们互不干扰。

**Q: static局部变量和全局变量在内存中的位置有区别吗？**

A: 没有本质区别。两者都存储在.bss段（未初始化或初始化为0）或.data段（初始化为非零值），生命周期都是整个程序运行期间。区别仅在于作用域：static局部变量只能在定义它的函数内访问，而全局变量可以从文件内任何地方访问。

## 相关链接

- [volatile与const](volatile-const.md) — static与volatile的组合
- [内存模型与段](memory-model.md) — static变量在内存中的位置
- [预处理器与宏](preprocessor.md) — 宏与static的配合使用
