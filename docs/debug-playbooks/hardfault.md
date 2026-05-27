# HardFault 定位

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：HardFault 是 Cortex-M 处理器遇到严重错误时触发的异常，定位它的关键是保存现场、分析 SCB 寄存器、回溯栈帧。

## 它解决什么问题？

HardFault 是嵌入式开发中最常见的"死亡"信号——当 Cortex-M 处理器遇到无法处理的错误（如访问非法内存地址、执行未定义指令、除零错误等），就会触发 HardFault 异常。如果没有正确处理，程序会陷入 HardFault_Handler 中的死循环，整个系统看起来就像"卡死了"。

HardFault 本身不是问题的原因，而是问题的结果。定位 HardFault 的核心任务是从故障现场（寄存器状态、栈内容）反推出触发异常的真正原因和代码位置。这就像车祸调查——HardFault 是车祸现场，工程师需要从刹车痕迹、碰撞角度等证据推断出事故原因。

Cortex-M 处理器在触发异常时会自动将部分寄存器压入栈中（R0-R3、R12、LR、PC、xPSR），同时在 SCB（System Control Block）的故障状态寄存器中记录故障类型。通过分析这些信息，可以精确定位到触发异常的代码行和故障原因。

## 嵌入式常见场景

- **空指针解引用**：函数指针未初始化就调用，或结构体指针为 NULL 时访问成员。
- **栈溢出**：递归太深或局部数组太大，覆盖了栈外的内存区域。
- **外设访问错误**：访问了未使能时钟的外设寄存器，或地址对齐错误。

## 最小代码示例

```c
/*
 * HardFault 处理器：保存现场信息并记录故障原因
 * 这段代码放在 stm32fxxx_it.c 或替换默认的 HardFault_Handler
 */
#include "stm32f1xx_hal.h"
#include <stdio.h>

/* 故障信息结构体 */
typedef struct {
    uint32_t r0;
    uint32_t r1;
    uint32_t r2;
    uint32_t r3;
    uint32_t r12;
    uint32_t lr;
    uint32_t pc;
    uint32_t xpsr;
} fault_frame_t;

/* 全局变量，供调试器查看 */
volatile uint32_t fault_cfsr  = 0;
volatile uint32_t fault_hfsr  = 0;
volatile uint32_t fault_dfsr  = 0;
volatile uint32_t fault_bfar  = 0;
volatile uint32_t fault_mmar  = 0;
volatile uint32_t fault_lr    = 0;
volatile uint32_t fault_sp    = 0;
volatile fault_frame_t *fault_frame = NULL;

void HardFault_Handler(void) {
    /* 获取栈指针：根据 LR 判断使用的是 MSP 还是 PSP */
    __asm volatile (
        "TST LR, #4       \n"  /* 测试 LR 的 bit2 */
        "ITE EQ           \n"
        "MRSEQ R0, MSP    \n"  /* bit2=0: 使用 MSP */
        "MRSNE R0, PSP    \n"  /* bit2=1: 使用 PSP */
        "MOV %0, R0       \n"
        : "=r" (fault_frame)
    );

    /* 保存故障寄存器 */
    fault_cfsr = SCB->CFSR;
    fault_hfsr = SCB->HFSR;
    fault_dfsr = SCB->DFSR;
    fault_bfar = SCB->BFAR;
    fault_mmar = SCB->MMFAR;
    fault_lr   = fault_frame->lr;
    fault_sp   = (uint32_t)fault_frame;

    /* 死循环，方便调试器捕获 */
    while (1) {
        __NOP();
    }
}
```

## 常见错误

1. **没有保存现场就复位**：在 HardFault_Handler 中直接调用 NVIC_SystemReset()，导致所有故障信息丢失。应该先保存寄存器，再考虑复位。
2. **不理解 CFSR 寄存器的含义**：CFSR（Configurable Fault Status Register）包含了多个故障标志位，每个位对应不同的故障类型，需要逐位分析。
3. **混淆 MSP 和 PSP**：如果程序使用了 RTOS 或双栈（main stack + process stack），需要根据 LR 的 bit2 判断使用的是哪个栈指针。
4. **栈溢出导致故障信息被破坏**：如果 HardFault 是由栈溢出引起的，那么栈中保存的故障帧可能已经被覆盖，此时需要结合 SCB 寄存器分析。
5. **编译器优化导致回溯困难**：-O2 优化会省略帧指针，使得 backtrace 不完整。调试时建议使用 -O0 或 -Og。

## 调试方法

**CFSR 寄存器位域分析：**

| 位域 | 名称 | 含义 | 常见原因 |
|------|------|------|----------|
| bit0 | IACCVIOL | 指令访问违规 | 从非代码区取指 |
| bit1 | DACCVIOL | 数据访问违规 | 访问未映射或受保护的内存 |
| bit3 | MUNSTKERR | 出栈错误 | 栈被破坏 |
| bit4 | MSTKERR | 入栈错误 | 栈溢出 |
| bit7 | MMARVALID | MMFAR 有效 | MMFAR 中保存了触发 MemManage 的地址 |
| bit8 | IBUSERR | 指令总线错误 | 从错误的地址取指 |
| bit9 | PRECISERR | 精确总线错误 | 访问了无效的外设地址 |
| bit25 | UNDEFINSTR | 未定义指令 | 跳转到了错误的地址 |
| bit26 | INVSTATE | 非法状态 | PC 指向了非对齐地址 |
| bit30 | FORCED | 强制 HardFault | 其他可配置故障升级为 HardFault |
| bit31 | DEBUGEVT | 调试事件 | 调试相关异常 |

**使用 GDB 定位 HardFault：**

```bash
# 连接目标
(gdb) target remote :3333
(gdb) monitor reset halt

# 查看 SCB 寄存器
(gdb) print /x SCB->CFSR
(gdb) print /x SCB->HFSR
(gdb) print /x SCB->BFAR

# 如果在 HardFault_Handler 中暂停，查看全局变量
(gdb) print /x fault_cfsr
(gdb) print /x fault_frame->pc    # 崩溃时的 PC 值
(gdb) print /x fault_frame->lr    # 崩溃时的 LR 值
(gdb) info line *fault_frame->pc   # 定位到源码行
```

## 面试问题

1. **HardFault 的常见触发原因有哪些？**
   参考答案：主要包括空指针解引用、栈溢出、访问未使能时钟的外设、内存对齐错误（LDR/STR 要求 4 字节对齐）、跳转到了非代码区（如将数据当作函数指针调用）、除零错误等。

2. **如何从 HardFault 现场定位到具体代码行？**
   参考答案：在 HardFault_Handler 中读取栈帧中的 PC 值（fault_frame->pc），这就是触发异常时的程序计数器。然后结合 .map 文件或 GDB 的 `info line *0x地址` 命令，即可定位到具体的源文件和行号。同时检查 LR 值可以确定是从哪个函数调用过来的。

3. **如何预防栈溢出导致的 HardFault？**
   参考答案：编译时使用 `-fstack-usage` 选项生成栈使用报告；在链接脚本中为栈预留足够空间；在栈底放置哨兵值（magic number），定期检查是否被覆盖；使用 MPU（Memory Protection Unit）在栈区域外设置保护区；对于 RTOS，使用 uxTaskGetStackHighWaterMark() 监控栈使用峰值。

## 相关链接

- [GDB 调试](gdb.md)
- [JTAG/SWD 调试](jtag-swd.md)
- [启动失败排查](boot-failure.md)
- [调试手册总览](index.md)
