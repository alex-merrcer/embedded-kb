# GDB 调试

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：GDB 是嵌入式调试的核心工具，通过 OpenOCD 等服务器连接目标芯片，实现断点、单步、变量查看、内存检查等调试功能。

## 它解决什么问题？

GDB（GNU Debugger）是 GNU 工具链中的调试器，在嵌入式领域通常使用 `arm-none-eabi-gdb` 版本来调试 ARM Cortex-M 芯片。它解决的核心问题是：如何在电脑上控制远端芯片的程序执行，并观察其内部状态。GDB 本身不直接连接硬件，而是通过 GDB Server（如 OpenOCD、J-Link GDB Server）作为中间层，将调试命令转发给调试探针，再由探针与目标芯片通信。

GDB 的强大之处在于它的灵活性和可编程性。你可以设置条件断点（当某个变量等于特定值时才停下来）、观察点（当某个内存地址被修改时暂停）、执行脚本自动化复杂的调试流程。在嵌入式场景下，GDB 还能直接读写外设寄存器，查看中断向量表，甚至在芯片运行时实时刷新变量值。

对于嵌入式工程师来说，掌握 GDB 命令行调试是基本功。虽然 IDE（如 STM32CubeIDE、Keil、VS Code）提供了图形化的调试界面，但它们底层都是调用 GDB。理解 GDB 的工作原理，能帮助你解决 IDE 调试器"不听话"的问题，也能在没有 IDE 的环境下（如 CI/CD 流水线、远程服务器）进行调试。

## 嵌入式常见场景

- **程序跑到一半卡死**：通过 GDB 暂停程序，查看当前执行位置和调用栈，定位死循环或阻塞点。
- **变量值异常**：设置 watchpoint 监控关键变量，找出是谁在意外修改它。
- **外设配置验证**：通过 GDB 直接读取外设寄存器地址，确认配置是否生效。

## 最小代码示例

```bash
# 启动 OpenOCD（连接 ST-Link 和 STM32F103）
openocd -f interface/stlink.cfg -f target/stm32f1x.cfg

# 在另一个终端启动 GDB
arm-none-eabi-gdb build/firmware.elf

# GDB 内部命令
(gdb) target remote :3333          # 连接 OpenOCD
(gdb) monitor reset halt            # 复位并暂停
(gdb) break main                    # 在 main 函数设断点
(gdb) continue                      # 运行到断点
(gdb) info locals                   # 查看局部变量
(gdb) print /x *0x40011000          # 读取外设寄存器
(gdb) monitor flash write_image erase build/firmware.bin 0x08000000
(gdb) monitor reset run             # 复位并运行
```

## 常见错误

1. **加载了 .bin 而不是 .elf 文件**：GDB 需要 ELF 文件中的调试符号（DWARF 信息）才能进行源码级调试。如果加载 .bin 文件，只能看到汇编指令。
2. **OpenOCD 配置与实际硬件不匹配**：使用了错误的 target 或 interface 配置文件，导致连接失败或行为异常。
3. **断点设在优化后的代码上**：编译器优化（-O2/-O3）会重排、内联、消除代码，导致断点位置与源码不对应。调试时建议使用 `-O0` 或 `-Og`。
4. **忘记 halt 就执行调试命令**：目标芯片还在运行时设置断点或读取变量可能得到不一致的结果。应该先 `monitor halt` 暂停芯片。
5. **GDB 和 OpenOCD 版本不兼容**：某些 GDB 版本与 OpenOCD 的 RSP 协议存在兼容性问题，导致命令执行异常。

## 调试方法

**标准调试流程：**

```bash
# 终端 1：启动 OpenOCD
openocd -f interface/stlink.cfg -f target/stm32f1x.cfg

# 终端 2：启动 GDB 并连接
arm-none-eabi-gdb -q build/firmware.elf \
  -ex "target remote :3333" \
  -ex "monitor reset halt" \
  -ex "load" \
  -ex "break main" \
  -ex "continue"
```

**常用 GDB 调试命令速查：**

| 命令 | 缩写 | 功能 |
|------|------|------|
| `break location` | `b` | 设置断点 |
| `continue` | `c` | 继续运行 |
| `next` | `n` | 单步（不进入函数） |
| `step` | `s` | 单步（进入函数） |
| `finish` | `fin` | 执行到当前函数返回 |
| `print expr` | `p` | 打印表达式值 |
| `info locals` | `i lo` | 查看局部变量 |
| `backtrace` | `bt` | 查看调用栈 |
| `watch expr` | - | 设置观察点 |
| `x /Nfx addr` | - | 检查内存内容 |
| `info registers` | `i r` | 查看寄存器 |
| `disassemble` | `disas` | 反汇编当前函数 |

**内存检查示例：**

```bash
# 查看 0x20000000 开始的 16 个 32 位十六进制值
(gdb) x /16xw 0x20000000

# 查看栈内容
(gdb) x /32xw $sp

# 查看某个结构体
(gdb) print /x my_peripheral->CR

# 监控变量变化
(gdb) watch my_global_var
(gdb) continue    # 当变量被修改时会暂停
```

## 面试问题

1. **GDB 如何调试嵌入式目标？请描述完整的调试链路。**
   参考答案：完整的调试链路是 GDB Client -> GDB Server（OpenOCD/J-Link Server）-> 调试探针（ST-Link/J-Link）-> SWD/JTAG 接口 -> 目标芯片。GDB 发送 RSP（Remote Serial Protocol）命令给 OpenOCD，OpenOCD 将其翻译为调试探针能理解的命令，探针再通过 SWD/JTAG 与芯片的调试逻辑交互。

2. **硬件断点和软件断点在 GDB 中如何体现？**
   参考答案：GDB 会自动选择断点类型。对于 Flash 中的代码，GDB 使用硬件断点（通过芯片的 FPB 单元），数量有限（通常 4-6 个）；对于 RAM 中的代码，GDB 使用软件断点（插入 BKPT 指令），数量不限。如果硬件断点用完，GDB 会提示 "Cannot insert breakpoint"。

3. **如何用 GDB 调试 HardFault？**
   参考答案：在 HardFault_Handler 中添加死循环或 `__BKPT(0)`，当程序暂停后用 `bt` 查看调用栈，`print /x SCB->CFSR` 查看故障状态寄存器，`info frame` 查看栈帧信息，从中提取崩溃时的 PC 值和 LR 值。

## 相关链接

- [JTAG/SWD 调试](jtag-swd.md)
- [HardFault 定位](hardfault.md)
- [串口日志调试](uart-logging.md)
- [调试手册总览](index.md)
