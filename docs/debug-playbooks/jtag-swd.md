# JTAG/SWD 调试

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：JTAG 和 SWD 是芯片内置的调试通道，通过几根信号线就能实现断点、单步、内存读写等核心调试功能。

## 它解决什么问题？

嵌入式开发中最痛苦的场景莫过于程序跑飞了却不知道发生了什么。JTAG（Joint Test Action Group）和 SWD（Serial Wire Debug）就是芯片厂商提供给工程师的"透视镜"——通过硬件调试接口，工程师可以直接读写芯片内部的寄存器和内存，设置断点让程序停在指定位置，单步执行观察变量变化。

JTAG 是一个历史悠久的标准，最初设计用于 PCB 板级测试（边界扫描），后来扩展为芯片调试接口。它需要至少 4 根信号线（TDI、TDO、TCK、TMS），有些实现还加上 TRST。SWD 是 ARM 公司推出的精简调试协议，只需要 2 根信号线（SWDIO、SWCLK），在引脚资源紧张的场景下更加实用。对于大多数 Cortex-M 系列芯片，SWD 是首选方案。

调试探针（如 ST-Link、J-Link、DAPLink）是连接电脑和目标芯片的桥梁。它们一端通过 USB 连接电脑上的 IDE 或 GDB，另一端通过 JTAG/SWD 接口连接目标芯片。调试探针负责协议转换，把电脑发出的调试命令翻译成芯片能理解的电信号。

## 嵌入式常见场景

- **新板首次调试**：焊接好第一块样板，用 ST-Link 连接 SWD 接口，确认能读取芯片 ID，再尝试烧录固件。
- **程序崩溃定位**：在 HardFault_Handler 入口设断点，通过调用栈回溯找到崩溃点。
- **外设寄存器检查**：程序运行异常时，直接查看外设寄存器的当前值，确认配置是否正确写入。

## 最小代码示例

```c
/*
 * SWD 接口引脚配置（以 STM32F103 为例）
 * SWDIO -> PA13
 * SWCLK -> PA14
 * 注意：这两个引脚默认就是 SWD 功能，无需额外配置
 * 如果要用作普通 GPIO，需要先禁用 SWD 功能
 */

/* 保留 SWD 调试功能，同时复用 PA13 为普通 GPIO（不推荐） */
void disable_swd_for_gpio(void) {
    /* 仅在确认不需要调试时才执行 */
    __HAL_RCC_AFIO_CLK_ENABLE();
    __HAL_AFIO_REMAP_SWJ_DISABLE(); /* 完全禁用 JTAG 和 SWD */
}

/* 推荐做法：保留 SWD，仅禁用 JTAG，释放 PA15/PB3/PB4 */
void disable_jtag_keep_swd(void) {
    __HAL_RCC_AFIO_CLK_ENABLE();
    __HAL_AFIO_REMAP_SWJ_NOJTAG(); /* 禁用 JTAG，保留 SWD */
}
```

## 常见错误

1. **SWD 引脚被意外复用**：配置 GPIO 时将 PA13/PA14 改为普通输出，导致调试器再也连不上芯片。解决方案是使用 BOOT0 引脚进入系统 bootloader，再擦除芯片。
2. **调试接口电气连接错误**：SWDIO 和 SWCLK 接反，或者忘记连接 GND。部分调试器还需要目标板供电参考（VTREF）。
3. **时钟速度过快**：调试器的 SWD 时钟频率超过了目标芯片在低功耗模式下的响应能力。解决方法是降低 SWD 时钟到 100kHz 以下。
4. **复位方式不当**：某些芯片需要通过调试器的 RESET 引脚执行硬件复位才能建立连接，仅靠软件复位不够。
5. **多调试器冲突**：同时连接了多个调试探针到同一目标，导致信号冲突。

## 调试方法

**连接验证流程：**

1. 确认物理连接：检查 SWD 四线（VCC/VTREF、GND、SWDIO、SWCLK）是否正确连接。
2. 读取芯片 ID：使用 `st-info --probe`（ST-Link）或 `JLinkExe` 的 `connect` 命令，确认能读到正确的芯片 ID。
3. 时钟设置：如果连接不稳定，尝试将 SWD 时钟降到 100kHz。
4. 复位策略：如果连接失败，尝试按住目标板复位键，在连接命令发出的瞬间松开。

**使用 ST-Link 命令行工具：**

```bash
# 查看连接的 ST-Link 和目标芯片信息
st-info --probe

# 擦除整片 Flash（用于解锁被读保护的芯片）
st-flash erase

# 烧录固件
st-flash write firmware.bin 0x08000000
```

**使用 J-Link 命令行工具：**

```bash
# 启动 J-Link 命令行
JLinkExe -device STM32F103C8 -if SWD -speed 4000

# 在 J-Link 命令行中
> connect
> mem32 0x1FFFF7E0 1     # 读取芯片 ID
> r                       # 复位
> g                       # 运行
> h                       # 暂停
```

## 面试问题

1. **SWD 和 JTAG 的主要区别是什么？什么场景下选择哪种？**
   参考答案：SWD 只需要 2 根信号线（SWDIO/SWCLK），JTAG 至少需要 4 根（TDI/TDO/TCK/TMS）。SWD 引脚占用少，适合引脚紧张的小封装芯片；JTAG 兼容性更广，支持边界扫描测试和多设备菊花链。日常开发中 Cortex-M 芯片推荐使用 SWD。

2. **调试器连不上目标芯片，你的排查步骤是什么？**
   参考答案：首先检查物理连接（线序、焊接、GND）；然后检查 SWD 引脚是否被复用为 GPIO；接着降低 SWD 时钟频率尝试；再尝试硬件复位方式连接；最后考虑芯片是否处于读保护或低功耗模式。

3. **什么是断点（Breakpoint）？硬件断点和软件断点有什么区别？**
   参考答案：断点是让程序在指定位置暂停执行的机制。硬件断点通过芯片内置的 FPB（Flash Patch and Breakpoint）单元实现，数量有限（通常 4-6 个），但可以在 Flash 中的任意位置设置；软件断点通过替换指令为 BKPT 指令实现，数量不限，但只能在 RAM 中使用。

## 相关链接

- [GDB 调试](gdb.md)
- [HardFault 定位](hardfault.md)
- [调试手册总览](index.md)
