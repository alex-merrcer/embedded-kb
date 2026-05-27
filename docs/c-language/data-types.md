# 数据类型与大小

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：在嵌入式开发中，精确控制数据类型的大小和符号性是避免隐式转换陷阱和硬件通信错误的关键。

## 它解决什么问题？

C语言的基本数据类型（如int、long）在不同平台和编译器上具有不同的大小。在x86桌面环境中，int通常是32位；但在某些16位嵌入式编译器中，int可能是16位。这种不确定性在嵌入式开发中是致命的——当你需要精确控制寄存器位宽或解析通信协议数据包时，类型大小的歧义会导致严重的bug。

为了解决这个问题，C99标准引入了<stdint.h>头文件，提供了固定宽度的整数类型（如uint8_t、int32_t），让开发者能够明确指定数据的位宽。同时，<stddef.h>中的size_t类型用于表示对象的大小，在内存分配和数组索引中广泛使用。

字节序（Endianness）是另一个与数据类型密切相关的问题。当MCU通过SPI、I2C或UART与其他设备通信时，多字节数据的字节排列顺序（大端或小端）必须与对方设备一致，否则接收到的数据将被错误解析。

## 嵌入式常见场景

**通信协议解析**：当你通过UART接收到一个包含温度数据的4字节数据包时，需要根据协议规定的数据类型（如int16_t或uint16_t）和字节序来正确解析数值。使用错误的类型会导致温度值偏差巨大。

**寄存器映射**：MCU的寄存器通常是32位宽度。使用uint32_t类型来映射寄存器地址，确保读写操作的位宽与硬件匹配。如果错误地使用了uint8_t指针访问32位寄存器，只能读取到其中1个字节。

**DMA缓冲区对齐**：配置DMA传输时，缓冲区的大小和对齐方式必须与DMA控制器的要求匹配。使用size_t来管理缓冲区大小，避免因类型不匹配导致的对齐错误。

## 最小代码示例

```c
#include <stdint.h>
#include <stdio.h>

int main(void) {
    // 固定宽度类型 —— 明确位宽，跨平台安全
    uint8_t  sensor_id   = 0xAB;
    int16_t  temperature = -250;   // 表示 -25.0 度 (x10)
    uint32_t timestamp   = 1700000000;

    // size_t 用于内存大小和索引
    size_t buffer_size = 1024;

    printf("sensor_id:   0x%02X (%u bytes)\n", sensor_id, sizeof(sensor_id));
    printf("temperature: %d (%u bytes)\n", temperature, sizeof(temperature));
    printf("timestamp:   %lu (%u bytes)\n", (unsigned long)timestamp, sizeof(timestamp));
    printf("buffer_size: %u (%u bytes)\n", (unsigned)buffer_size, sizeof(buffer_size));

    // 字节序检测
    uint32_t value = 0x01020304;
    uint8_t *p = (uint8_t *)&value;
    if (p[0] == 0x04) {
        printf("Little Endian\n");
    } else {
        printf("Big Endian\n");
    }

    return 0;
}
```

## 常见错误

1. **假设int永远是32位**：在某些16位编译器上int是16位。在嵌入式开发中，始终使用stdint.h中的固定宽度类型，不要依赖int的大小。

2. **混用有符号和无符号类型**：`uint8_t a = 10; int8_t b = -5; if (a > b)` 这个比较可能出乎意料，因为b会被隐式转换为无符号数（变成251）。在嵌入式中，隐式类型转换是bug的温床。

3. **忽略size_t的无符号性**：`for (size_t i = n - 1; i >= 0; i--)` 这个循环永远不会终止，因为size_t是无符号的，当i为0时减1会变成一个极大的数。

4. **在指针转换时忽略对齐要求**：将uint8_t*转换为uint32_t*可能导致未对齐访问，在某些ARM Cortex-M核心上会触发HardFault。

5. **字节序假设错误**：在不同架构的设备间通信时，假设对方使用相同的字节序，导致多字节数据解析错误。

## 调试方法

- 使用`sizeof()`在编译时验证所有关键类型的大小，配合`_Static_assert(sizeof(uint32_t) == 4, "uint32_t must be 4 bytes")`进行静态检查
- 在解析通信数据包时，用十六进制打印接收到的原始字节，对照协议文档逐字节验证
- 使用编译器选项`-Wconversion`开启隐式类型转换警告
- 通过内存窗口（Memory View）在调试器中直接观察变量的字节排列顺序

## 面试问题

**Q: 为什么嵌入式开发中推荐使用uint8_t而不是unsigned char？**

A: uint8_t明确表达了"8位无符号整数"的语义，而unsigned char的含义是"最小的可寻址存储单元"。在绝大多数平台上两者等价，但uint8_t的可读性和可移植性更好，能清楚地告诉读者这是一个8位数值而非字符。

**Q: 如何检测当前系统是大端还是小端？**

A: 将一个多字节整数（如0x01020304）存入内存，然后用char*指针逐字节读取。如果第一个字节是0x04则是小端（Little Endian），如果是0x01则是大端（Big Endian）。也可以使用联合体（union）来实现检测。

**Q: int和int32_t有什么区别？**

A: int的大小由编译器和目标平台决定（至少16位），而int32_t保证恰好32位。在嵌入式中，当你需要精确控制位宽时（如寄存器映射、协议解析），应使用int32_t；在一般计算中可以使用int。

## 相关链接

- [指针](pointers.md) — 指针类型与类型转换
- [结构体对齐与打包](struct-packing.md) — 数据对齐与内存布局
- [字节序与通信协议](../protocols/) — 通信中的字节序处理
