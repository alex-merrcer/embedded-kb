# 结构体与联合体

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：结构体让你将相关数据打包在一起，联合体让多个成员共享同一块内存——它们是嵌入式中组织数据和映射硬件寄存器的基本工具。

## 它解决什么问题？

嵌入式系统中，数据往往是结构化的：一个传感器数据包可能包含温度、湿度、时间戳等多个字段；一个通信协议帧可能包含帧头、数据长度、有效载荷、校验和等部分。结构体（struct）提供了将这些相关字段组织在一起的方式，提高了代码的可读性和可维护性。

联合体（union）则解决了一个特殊需求：在同一块内存中存储不同类型的数据。在嵌入式中，联合体最常见的用途是"类型双关"（type punning）——比如将一个32位整数拆分为4个字节来访问，或者将一个寄存器的值按位域和整体值两种方式来访问。

当结构体与位域（bit-field）结合使用时，可以直接映射硬件寄存器的位布局，使得寄存器操作变得直观且类型安全。

## 嵌入式常见场景

**协议数据包定义**：通信协议的数据帧通常用结构体来定义。帧头、命令字、数据长度、有效载荷、CRC校验等字段通过结构体组织，方便序列化和反序列化。

**寄存器映射**：MCU的外设寄存器组可以用结构体来映射。将结构体指针指向外设基地址，就可以通过结构体成员名来访问各个寄存器，比直接使用地址偏移更可读。

**数据类型转换**：使用联合体在不同的数据类型之间进行转换。例如，将一个float的4个字节分别读出进行传输，或者将接收到的字节流组装为32位整数。

## 最小代码示例

```c
#include <stdint.h>
#include <stdio.h>
#include <string.h>

// 结构体 —— 传感器数据包
typedef struct {
    uint8_t  sensor_id;
    int16_t  temperature;   // x10, 如 235 表示 23.5°C
    uint16_t humidity;      // x10
    uint32_t timestamp;
} __attribute__((packed)) SensorPacket_t;

// 联合体 —— 32位寄存器的位访问
typedef union {
    uint32_t value;
    struct {
        uint32_t enable    : 1;
        uint32_t mode      : 2;
        uint32_t reserved  : 29;
    } bits;
} ControlReg_t;

// 联合体 —— 字节拆分
typedef union {
    uint32_t word;
    uint8_t  bytes[4];
} WordToBytes_t;

int main(void) {
    // 1. 结构体使用
    SensorPacket_t pkt = {
        .sensor_id   = 1,
        .temperature = 235,
        .humidity    = 600,
        .timestamp   = 1700000000
    };
    printf("Sensor %u: %.1f°C, %.1f%%\n",
           pkt.sensor_id,
           pkt.temperature / 10.0,
           pkt.humidity / 10.0);

    // 2. 联合体用于寄存器操作
    ControlReg_t ctrl = {0};
    ctrl.bits.enable = 1;
    ctrl.bits.mode   = 2;
    printf("Control reg: 0x%08lX\n", (unsigned long)ctrl.value);

    // 3. 联合体用于字节拆分
    WordToBytes_t converter;
    converter.word = 0x12345678;
    printf("Bytes: %02X %02X %02X %02X\n",
           converter.bytes[0], converter.bytes[1],
           converter.bytes[2], converter.bytes[3]);

    // 4. 指针方式访问结构体成员
    SensorPacket_t *p_pkt = &pkt;
    printf("ID via pointer: %u\n", p_pkt->sensor_id);

    return 0;
}
```

## 常见错误

1. **忽略结构体对齐和填充**：编译器会在成员之间插入填充字节以满足对齐要求。`struct { uint8_t a; uint32_t b; }` 在32位MCU上通常占8字节而非5字节。如果不注意，直接将结构体用于DMA传输或协议解析时会出错。参见[结构体对齐与打包](struct-packing.md)。

2. **联合体中读取最近未写入的成员**：写入union的一个成员后读取另一个成员，这在C标准中是未定义行为（尽管在嵌入式中常被这样使用）。需要注意编译器对此的处理方式。

3. **结构体赋值中的浅拷贝问题**：如果结构体包含指针成员，赋值操作只复制指针值（地址），不复制指针指向的数据。两个结构体的指针成员将指向同一块内存。

4. **在头文件中定义结构体变量**：如果在头文件中定义（而非声明）结构体变量，多个源文件包含该头文件时会导致链接器报"重复定义"错误。头文件中应该只定义结构体类型，变量定义放在源文件中。

5. **位域的可移植性问题**：位域成员的排列顺序（从高位到低位还是反过来）是由编译器决定的，不同编译器可能不同。在跨平台项目中直接用位域映射硬件寄存器可能在换编译器后出错。

## 调试方法

- 使用`sizeof()`检查结构体的实际大小，确认是否符合预期（尤其是packed结构体）
- 在调试器中展开结构体变量，逐个检查成员的值和内存布局
- 使用`offsetof()`宏检查各成员的偏移量，验证是否与协议或寄存器定义一致
- 用`memcpy`而非直接指针转换来进行结构体的序列化/反序列化，更安全

## 面试问题

**Q: struct和union的区别是什么？各自的应用场景？**

A: struct的成员各自占用独立的内存，总大小至少为各成员大小之和（含对齐填充）；union的所有成员共享同一块内存，总大小等于最大成员的大小。struct用于组织相关数据（如数据包、配置参数），union用于类型双关或在同一内存中存储互斥的数据（如寄存器的位域和整体访问）。

**Q: 为什么嵌入式代码中常用packed结构体？**

A: 因为硬件协议和寄存器的定义是固定的，没有对齐填充。如果不使用packed，编译器添加的填充字节会导致结构体的内存布局与硬件定义不匹配，通信数据解析就会出错。但packed结构体可能导致非对齐访问，在某些平台上影响性能甚至触发异常。

**Q: 如何用结构体映射MCU的外设寄存器？**

A: 定义一个结构体，成员按寄存器偏移量排列，使用volatile修饰（因为寄存器值可能被硬件改变）。然后将结构体指针强制转换为外设基地址。这样就可以通过`peripheral->register_name`来访问寄存器，比直接用地址偏移更清晰。

## 相关链接

- [枚举与位域](enums-bitfields.md) — 枚举与位域的深入使用
- [结构体对齐与打包](struct-packing.md) — 对齐规则与packed属性
- [volatile与const](volatile-const.md) — 寄存器映射中的volatile
- [位操作](bit-manipulation.md) — 不使用位域的寄存器操作方式
