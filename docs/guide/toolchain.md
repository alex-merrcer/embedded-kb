# 常用工具链

<span class="status-tag ai-draft">AI 草稿</span>

> 嵌入式开发中常用的编译器、构建系统、调试工具和配置工具的全面介绍与对比。

## 概览

嵌入式开发涉及多种工具的协同工作。下图展示了典型的工具链关系：

```
源代码 (.c/.h)
     │
     ▼
┌─────────────┐     ┌──────────────┐
│  STM32CubeMX │     │  ESP-IDF     │
│  (配置生成)   │     │  (配置管理)   │
└──────┬──────┘     └──────┬───────┘
       │                   │
       ▼                   ▼
┌─────────────────────────────────┐
│        构建系统 (CMake/Make)      │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  编译器 (arm-none-eabi-gcc /     │
│          xtensa-esp32-elf-gcc)   │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  固件文件 (.elf / .bin / .hex)   │
└──────────────┬──────────────────┘
               │
               ▼
┌─────────────────────────────────┐
│  烧录/调试 (OpenOCD / J-Link /   │
│             esptool)             │
└─────────────────────────────────┘
```

---

## GCC for ARM (arm-none-eabi-gcc)

GNU Compiler Collection 的 ARM 交叉编译版本，是 STM32 开发中最常用的编译器。

### 基本信息

| 属性 | 说明 |
|------|------|
| 官方地址 | https://developer.arm.com/downloads/-/gnu-rm |
| 支持架构 | ARM Cortex-M / Cortex-R / Cortex-A |
| 编译语言 | C, C++, 汇编 |
| 输出格式 | ELF, BIN, HEX |
| 许可证 | GPL |

### 工具链组成

```bash
arm-none-eabi-gcc      # C 编译器
arm-none-eabi-g++      # C++ 编译器
arm-none-eabi-as       # 汇编器
arm-none-eabi-ld       # 链接器
arm-none-eabi-objcopy  # 目标文件格式转换
arm-none-eabi-objdump  # 反汇编工具
arm-none-eabi-size     # 查看固件大小
arm-none-eabi-gdb      # GDB 调试器
arm-none-eabi-nm       # 查看符号表
```

### 常用编译选项

```bash
# 基本编译命令
arm-none-eabi-gcc -c \
    -mcpu=cortex-m3 \           # 目标 CPU
    -mthumb \                   # Thumb 指令集
    -mfloat-abi=soft \          # 浮点 ABI（soft/softfp/hard）
    -O2 \                       # 优化等级
    -Wall \                     # 开启所有警告
    -g \                        # 生成调试信息
    -DSTM32F103xB \             # 定义芯片宏
    -I./include \               # 头文件搜索路径
    -o main.o \                 # 输出文件
    src/main.c                  # 源文件

# 链接命令
arm-none-eabi-gcc \
    -mcpu=cortex-m3 \
    -mthumb \
    -T linker_script.ld \       # 链接脚本
    -Wl,--gc-sections \         # 移除未使用的段
    -Wl,-Map=output.map \       # 生成映射文件
    -o output.elf \
    main.o startup.o

# 生成 BIN/HEX 文件
arm-none-eabi-objcopy -O binary output.elf output.bin
arm-none-eabi-objcopy -O ihex output.elf output.hex

# 查看固件大小
arm-none-eabi-size output.elf
```

### 优化等级说明

| 等级 | 选项 | 说明 | 适用场景 |
|------|------|------|----------|
| 无优化 | `-O0` | 不优化，便于调试 | 调试阶段 |
| 基本优化 | `-O1` | 基础优化，编译较快 | 一般开发 |
| 推荐优化 | `-O2` | 平衡性能和大小 | 发布版本 |
| 大小优化 | `-Os` | 优先减小体积 | Flash 空间紧张 |
| 最大优化 | `-O3` | 最大性能优化 | 性能关键代码 |

---

## CMake / Make

### CMake

CMake 是一个跨平台的构建系统生成器，通过 `CMakeLists.txt` 文件描述构建规则，生成对应平台的构建文件。

**基本 CMakeLists.txt 模板（STM32 项目）：**

```cmake
cmake_minimum_required(VERSION 3.20)
project(my_embedded_project C ASM)

# 工具链设置
set(CMAKE_SYSTEM_NAME Generic)
set(CMAKE_SYSTEM_PROCESSOR arm)
set(CMAKE_C_COMPILER arm-none-eabi-gcc)
set(CMAKE_ASM_COMPILER arm-none-eabi-gcc)

# 编译选项
set(MCU_FLAGS -mcpu=cortex-m3 -mthumb)
add_compile_options(${MCU_FLAGS} -Wall -O2 -g)
add_link_options(${MCU_FLAGS} -T ${CMAKE_SOURCE_DIR}/linker.ld)

# 源文件
add_executable(${PROJECT_NAME}.elf
    src/main.c
    src/system_stm32f1xx.c
    startup/startup_stm32f103xb.s
)

# 后处理：生成 bin/hex
add_custom_command(TARGET ${PROJECT_NAME}.elf POST_BUILD
    COMMAND arm-none-eabi-objcopy -O binary ${PROJECT_NAME}.elf ${PROJECT_NAME}.bin
    COMMAND arm-none-eabi-objcopy -O ihex ${PROJECT_NAME}.elf ${PROJECT_NAME}.hex
    COMMAND arm-none-eabi-size ${PROJECT_NAME}.elf
)
```

### Make

Make 是经典的构建工具，通过 Makefile 描述依赖关系和构建规则。

**基本 Makefile 模板：**

```makefile
# 工具链
CC = arm-none-eabi-gcc
OBJCOPY = arm-none-eabi-objcopy
SIZE = arm-none-eabi-size

# 目标
TARGET = my_project

# 源文件
C_SOURCES = src/main.c src/system_stm32f1xx.c
ASM_SOURCES = startup/startup_stm32f103xb.s

# 编译选项
CFLAGS = -mcpu=cortex-m3 -mthumb -Wall -O2 -g -DSTM32F103xB
LDFLAGS = -mcpu=cortex-m3 -mthumb -T linker.ld -Wl,--gc-sections

# 构建规则
all: $(TARGET).bin

$(TARGET).elf: $(C_SOURCES) $(ASM_SOURCES)
	$(CC) $(CFLAGS) $(LDFLAGS) -o $@ $^

$(TARGET).bin: $(TARGET).elf
	$(OBJCOPY) -O binary $< $@
	$(OBJCOPY) -O ihex $< $(TARGET).hex
	$(SIZE) $<

clean:
	rm -f *.elf *.bin *.hex *.o *.map
```

---

## OpenOCD / J-Link GDB Server

### OpenOCD

Open On-Chip Debugger 是一个开源的调试和编程工具，支持多种调试探针和目标芯片。

**安装：**

```bash
# Ubuntu/Debian
sudo apt install openocd

# macOS (Homebrew)
brew install open-ocd

# Windows：从 http://openocd.org/ 下载预编译版本
```

**常用命令：**

```bash
# 启动 OpenOCD（STM32F103 + ST-Link）
openocd -f interface/stlink.cfg -f target/stm32f1x.cfg

# 启动 OpenOCD（STM32F4 + J-Link）
openocd -f interface/jlink.cfg -f target/stm32f4x.cfg

# 通过 Telnet 连接 OpenOCD
telnet localhost 4444

# Telnet 中的常用命令
reset halt                  # 复位并暂停
flash write_image erase firmware.bin 0x08000000  # 烧录固件
reset run                   # 复位并运行
exit                        # 退出
```

**GDB 调试会话：**

```bash
# 终端 1：启动 OpenOCD
openocd -f interface/stlink.cfg -f target/stm32f1x.cfg

# 终端 2：启动 GDB
arm-none-eabi-gdb output.elf

# GDB 中连接 OpenOCD
(gdb) target remote :3333
(gdb) monitor reset halt
(gdb) load
(gdb) break main
(gdb) continue
```

### J-Link GDB Server

SEGGER 提供的专用 GDB 服务器，性能优于 OpenOCD，支持更多高级功能。

```bash
# 启动 J-Link GDB Server
JLinkGDBServer -device STM32F103C8 -if SWD -speed 4000

# GDB 连接
arm-none-eabi-gdb output.elf
(gdb) target remote :2331
(gdb) monitor flash download = 1
(gdb) load
(gdb) run
```

**J-Link vs OpenOCD 对比：**

| 特性 | OpenOCD | J-Link GDB Server |
|------|---------|-------------------|
| 价格 | 免费开源 | 免费（配合 J-Link 硬件） |
| 支持探针 | ST-Link, J-Link, CMSIS-DAP 等 | 仅 J-Link |
| 下载速度 | 较快 | 更快 |
| RTOS 感知 | 有限支持 | 完善支持 |
| 配置复杂度 | 中等 | 简单 |
| 社区支持 | 活跃 | 官方支持 |

---

## STM32CubeMX

STM32CubeMX 是 ST 官方的图形化配置工具，用于生成 STM32 初始化代码。

### 核心功能

- **引脚配置**：图形化界面配置 GPIO 复用功能
- **时钟树配置**：可视化配置系统时钟和外设时钟
- **外设配置**：配置 UART、SPI、I2C、TIM 等外设参数
- **中间件配置**：FreeRTOS、FatFS、LwIP 等
- **代码生成**：生成 HAL 库或 LL 库的初始化代码
- **功耗估算**：估算不同配置下的功耗

### 使用流程

```
1. 选择芯片型号
       │
       ▼
2. 配置引脚（Pinout）
       │
       ▼
3. 配置时钟树（Clock Configuration）
       │
       ▼
4. 配置外设（Configuration）
       │
       ▼
5. 生成代码（Generate Code）
       │
       ▼
6. 在 IDE 中编写业务逻辑
```

### 注意事项

- CubeMX 生成的代码放在 `/* USER CODE BEGIN */` 和 `/* USER CODE END */` 之间，重新生成代码时不会被覆盖
- 建议使用 HAL 库（可移植性好）而非 LL 库（更接近寄存器操作）
- 时钟树配置错误是常见问题源，务必仔细核对 HSE/HSI 频率和 PLL 参数

---

## ESP-IDF 工具

ESP-IDF（Espressif IoT Development Framework）是乐鑫官方的开发框架，支持 ESP32 全系列芯片。

### 主要组件

```bash
idf.py                  # 构建系统命令行工具
esptool.py              # 固件烧录工具
espefuse.py             # eFuse 编程工具
espsecure.py            # 固件签名和加密工具
monitor.py              # 串口监视器
```

### 项目结构

```
my_project/
├── CMakeLists.txt          # 项目级 CMake 配置
├── sdkconfig               # 项目配置（menuconfig 生成）
├── sdkconfig.defaults      # 默认配置
├── main/
│   ├── CMakeLists.txt      # 组件级 CMake 配置
│   └── main.c              # 应用入口
├── components/             # 自定义组件
│   └── my_component/
│       ├── CMakeLists.txt
│       ├── include/
│       └── src/
└── managed_components/     # 管理的组件（自动下载）
```

### 常用命令

```bash
idf.py set-target esp32     # 设置目标芯片
idf.py menuconfig           # 打开配置菜单
idf.py build                # 编译项目
idf.py flash                # 烧录固件
idf.py monitor              # 串口监视器
idf.py flash monitor        # 烧录并监视
idf.py clean                # 清理构建
idf.py fullclean            # 完全清理（含依赖）
idf.py size                 # 查看固件大小
idf.py size-components      # 按组件查看大小
idf.py create-component    # 创建新组件
idf.py add-dependency      # 添加组件依赖
```

---

## PlatformIO

PlatformIO 是一个跨平台、跨架构的嵌入式开发工具，支持 40+ 开发框架和 1000+ 开发板。

### 核心优势

- **统一的项目管理**：通过 `platformio.ini` 配置文件管理项目
- **跨平台支持**：STM32、ESP32、Arduino、NXP 等
- **库管理器**：方便地安装和管理第三方库
- **集成调试**：内置 GDB 调试支持
- **CI/CD 集成**：支持命令行构建，便于自动化

### 配置文件示例

```ini
; STM32 + FreeRTOS 项目
[env:stm32_freertos]
platform = ststm32
board = genericSTM32F103C8
framework = stm32cube
upload_protocol = stlink
debug_tool = stlink
lib_deps =
    ; FreeRTOS 通过 STM32CubeMX 配置

; ESP32 项目
[env:esp32_project]
platform = espressif32
board = esp32dev
framework = espidf
monitor_speed = 115200
upload_speed = 921600

; 多环境配置（调试/发布）
[env:debug]
build_type = debug
build_flags = -DDEBUG -O0

[env:release]
build_type = release
build_flags = -DNDEBUG -O2
```

### CLI 命令

```bash
pio project init             # 初始化新项目
pio run                      # 编译
pio run -t upload            # 烧录
pio run -t clean             # 清理
pio device monitor           # 串口监视器
pio debug                    # 启动调试
pio lib install "库名"       # 安装库
pio pkg install "包名"       # 安装包
pio project init --ide vscode # 生成 VS Code 配置
```

---

## 工具链对比

### 整体方案对比

| 特性 | STM32CubeIDE | VS Code + PlatformIO | VS Code + ESP-IDF | VS Code + CMake + GCC |
|------|-------------|---------------------|--------------------|----------------------|
| **目标平台** | STM32 专用 | 多平台 | ESP32 专用 | 多平台 |
| **上手难度** | 低 | 低 | 中 | 高 |
| **灵活性** | 中 | 高 | 中 | 最高 |
| **代码生成** | 内置 CubeMX | 需单独使用 | 需 menuconfig | 手动配置 |
| **调试支持** | 完善 | 良好 | 良好 | 需手动配置 |
| **构建速度** | 中 | 快 | 中 | 最快 |
| **资源占用** | 高 | 中 | 中 | 低 |
| **社区支持** | ST 官方 | PlatformIO 社区 | 乐鑫官方 | 广泛 |
| **适合场景** | STM32 快速开发 | 多平台项目 | ESP32 专业开发 | 高度定制化 |

### 编译器对比

| 编译器 | 目标架构 | 优化能力 | 生态支持 | 许可证 |
|--------|----------|----------|----------|--------|
| arm-none-eabi-gcc | ARM Cortex-M/R | 好 | 广泛 | GPL |
| ARM Compiler 6 (armclang) | ARM 全系列 | 最好 | ARM 官方 | 商业 |
| xtensa-esp32-elf-gcc | ESP32 系列 | 好 | 乐鑫维护 | GPL |
| Clang (LLVM) | 多架构 | 好 | 广泛 | Apache 2.0 |

### 调试工具对比

| 工具 | 开源 | 支持探针 | 下载速度 | RTOS 支持 | 易用性 |
|------|------|----------|----------|-----------|--------|
| OpenOCD | 是 | 多种 | 快 | 有限 | 中 |
| J-Link GDB Server | 否 | J-Link | 最快 | 完善 | 高 |
| STM32CubeProgrammer | 否 | ST-Link | 快 | 无 | 高 |
| esptool | 是 | USB 串口 | 快 | N/A | 高 |

## 相关链接

- [入门指南总览](index.md) - 知识库整体导航
- [学习路线图](roadmap.md) - 分阶段学习计划
- [开发环境搭建](dev-setup.md) - 环境配置指南
