# 位操作

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：位操作是嵌入式工程师的必备技能——通过置位、清位、翻转和掩码操作，你可以用C代码精确控制硬件的每一个比特。

## 它解决什么问题？

MCU的外设控制寄存器中，每一位或每一组位都有特定的功能含义。一个32位的GPIO配置寄存器中，可能第0-1位控制模式（输入/输出/复用/模拟），第2-3位控制速度，第4-5位控制上拉/下拉，第8位控制输出类型。要配置某个功能，你需要修改寄存器中的特定位而不影响其他位——这就是位操作的核心需求。

位操作的四种基本动作是：**置位**（将某位设为1）、**清位**（将某位设为0）、**翻转**（将某位取反）、**读取**（检查某位是0还是1）。通过组合这四种基本操作和移位运算，可以实现对寄存器任意位域的精确控制。

位操作不仅用于硬件寄存器，还广泛用于标志位管理（用一个字节的各个位表示8个独立的布尔状态）、数据编码/解码、以及各种算法优化中。

## 嵌入式常见场景

**GPIO配置**：配置GPIO引脚的模式（输入/输出/模拟/复用）、速度、上下拉等参数，需要修改配置寄存器中的特定位域。

**外设使能/禁用**：大多数MCU的外设通过控制寄存器中的某一位来使能或禁用。开启UART、SPI、I2C等外设的第一步就是设置对应寄存器的使能位。

**状态标志管理**：用一个uint8_t变量的各个位作为独立的标志，可以同时管理8个布尔状态，节省RAM空间。

## 最小代码示例

```c
#include <stdint.h>
#include <stdio.h>

// 位操作宏 —— 嵌入式必备工具箱
#define BIT(n)              (1U << (n))
#define SET_BIT(reg, bit)   ((reg) |= (bit))
#define CLR_BIT(reg, bit)   ((reg) &= ~(bit))
#define TOG_BIT(reg, bit)   ((reg) ^= (bit))
#define READ_BIT(reg, bit)  ((reg) & (bit))
#define BIT_IS_SET(reg, bit) (((reg) & (bit)) != 0)

// 多位域操作
#define MODIFY_REG(reg, mask, pos, val) \
    ((reg) = ((reg) & ~(mask)) | (((val) << (pos)) & (mask)))

int main(void) {
    uint32_t reg = 0x00000000;

    // 1. 置位 —— 设置 bit 3
    SET_BIT(reg, BIT(3));
    printf("After set bit 3:    0x%08lX\n", (unsigned long)reg);
    // 0x00000008

    // 2. 置位 —— 设置 bit 7
    SET_BIT(reg, BIT(7));
    printf("After set bit 7:    0x%08lX\n", (unsigned long)reg);
    // 0x00000088

    // 3. 清位 —— 清除 bit 3
    CLR_BIT(reg, BIT(3));
    printf("After clear bit 3:  0x%08lX\n", (unsigned long)reg);
    // 0x00000080

    // 4. 翻转 —— 翻转 bit 7
    TOG_BIT(reg, BIT(7));
    printf("After toggle bit 7: 0x%08lX\n", (unsigned long)reg);
    // 0x00000000

    // 5. 读取位
    reg = 0x000000A5;  // 1010 0101
    printf("Bit 0 is %s\n", BIT_IS_SET(reg, BIT(0)) ? "SET" : "CLEAR");
    printf("Bit 1 is %s\n", BIT_IS_SET(reg, BIT(1)) ? "SET" : "CLEAR");

    // 6. 位域操作 —— 修改 bit[7:4] 为 0xA
    reg = 0x00000000;
    MODIFY_REG(reg, 0xF0, 4, 0xA);
    printf("After modify [7:4]=0xA: 0x%08lX\n", (unsigned long)reg);
    // 0x000000A0

    // 7. 标志位管理
    uint8_t flags = 0;
    #define FLAG_CONNECTED  BIT(0)
    #define FLAG_LOGGED_IN  BIT(1)
    #define FLAG_DATA_READY BIT(2)
    #define FLAG_ERROR      BIT(7)

    SET_BIT(flags, FLAG_CONNECTED);
    SET_BIT(flags, FLAG_DATA_READY);
    printf("Flags: 0x%02X\n", flags);
    printf("Connected: %s\n", BIT_IS_SET(flags, FLAG_CONNECTED) ? "Yes" : "No");
    printf("Error:     %s\n", BIT_IS_SET(flags, FLAG_ERROR) ? "Yes" : "No");

    // 8. 移位操作 —— 快速乘除2的幂
    uint16_t value = 100;
    printf("100 << 2 = %u (x4)\n", value << 2);
    printf("100 >> 1 = %u (/2)\n", value >> 1);

    return 0;
}
```

## 常见错误

1. **位序号混淆**：不同的MCU和文档对位的编号方式可能不同。有些从0开始从右到左（LSB=bit 0），有些从左到右。在使用位操作前，务必确认你的目标平台的位编号约定。

2. **移位量超出类型宽度**：`1 << 32` 对于32位整数是未定义行为（C标准规定移位量必须小于类型的位宽）。使用`1UL << n`确保操作数足够宽，或在移位前检查范围。

3. **有符号数的移位**：对有符号数进行右移时，行为是实现定义的（可能是算术右移或逻辑右移）。嵌入式中应始终对无符号数进行移位操作。

4. **清位时忘记取反**：`reg &= BIT(3)` 这个操作会清除除bit 3以外的所有位，而不是清除bit 3。正确写法是`reg &= ~BIT(3)`。这是初学者最常犯的错误。

5. **读-改-写竞态**：`reg |= BIT(3)` 实际上是三步操作（读取reg、修改、写回）。在中断环境中，如果ISR也在修改同一个寄存器，可能导致丢失ISR的修改。需要使用临界区保护或使用硬件的原子位操作（如STM32的BSRR寄存器）。

## 调试方法

- 使用printf以二进制格式打印寄存器值，直观查看每一位的状态（C标准库没有二进制打印，需要自定义函数）
- 在调试器的Memory窗口中以二进制模式查看寄存器的值
- 用逻辑分析仪或示波器观察GPIO引脚的实际电平变化
- 对于位域配置错误，逐位对比期望值和实际值，定位错误的位操作

## 面试问题

**Q: 如何将一个32位整数的第n位置1、清0、取反？**

A: 置1: `reg |= (1U << n);` 清0: `reg &= ~(1U << n);` 取反: `reg ^= (1U << n);`。注意使用`1U`而非`1`，确保在32位平台上不会出现未定义行为。

**Q: 如何判断一个整数中1的个数（popcount）？**

A: 常见方法有：(1) 循环移位并检查最低位：`while(n) { count += n & 1; n >>= 1; }` (2) Brian Kernighan算法：`while(n) { n &= (n-1); count++; }` 后者效率更高，循环次数等于1的个数。(3) 硬件指令——某些MCU（如ARM Cortex-M3+）提供CLZ或POPCount指令。

**Q: 读-改-写操作在嵌入式中有什么风险？如何解决？**

A: `reg |= BIT(n)` 是非原子操作，在执行过程中如果被中断打断，且ISR也修改了同一个寄存器，ISR的修改可能被主程序覆盖（丢失更新）。解决方案：(1) 在操作前关中断，操作后开中断；(2) 使用硬件提供的原子操作，如STM32的BSRR（置位/复位寄存器）可以只写特定位而不影响其他位。

## 相关链接

- [枚举与位域](enums-bitfields.md) — 使用位域结构体操作寄存器
- [volatile与const](volatile-const.md) — 寄存器操作中的volatile
- [预处理器与宏](preprocessor.md) — 位操作宏的定义
- [结构体与联合体](structs-unions.md) — 联合体用于位级访问
