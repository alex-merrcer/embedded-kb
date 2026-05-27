# 开发环境搭建

<span class="status-tag ai-draft">AI 草稿</span>

> 从零开始搭建嵌入式开发环境，覆盖 STM32 和 ESP32 两大主流平台的工具链配置。

## 概览

嵌入式开发环境的搭建是入门的第一步。本指南涵盖两个主流平台的开发环境配置：

| 平台 | 推荐方案 | 备选方案 |
|------|----------|----------|
| STM32 | VS Code + PlatformIO + arm-none-eabi-gcc | STM32CubeIDE |
| ESP32 | VS Code + ESP-IDF Extension | 命令行 ESP-IDF |

## STM32 开发环境

### 方案一：VS Code + PlatformIO（推荐）

PlatformIO 是一个跨平台的嵌入式开发工具，集成在 VS Code 中，提供项目管理、库管理、编译、烧录和调试的一体化体验。

**安装步骤：**

1. 安装 [VS Code](https://code.visualstudio.com/)
2. 在 VS Code 扩展商店中搜索并安装 `PlatformIO IDE`
3. 安装完成后重启 VS Code，等待 PlatformIO 核心组件下载完成

**创建第一个项目：**

```ini
; platformio.ini 配置示例
[env:stm32f103c8]
platform = ststm32
board = bluepill_f103c8
framework = stm32cube
upload_protocol = stlink
debug_tool = stlink
```

**项目结构：**

```
project/
├── platformio.ini          # 项目配置文件
├── include/                # 头文件
├── lib/                    # 项目依赖库
├── src/
│   └── main.c              # 主程序
└── test/                   # 测试代码
```

**常用命令（PlatformIO CLI）：**

```bash
# 编译
pio run

# 烧录
pio run --target upload

# 打开串口监视器
pio device monitor

# 清理构建产物
pio run --target clean
```

### 方案二：STM32CubeIDE

STM32CubeIDE 是 STMicroelectronics 官方提供的免费 IDE，基于 Eclipse，集成了 STM32CubeMX 配置工具。

**安装步骤：**

1. 前往 [STM32CubeIDE 下载页面](https://www.st.com/en/development-tools/stm32cubeide.html)
2. 注册 ST 账号并下载对应操作系统的安装包
3. 运行安装程序，按默认选项安装
4. 安装完成后启动，配置工作空间路径

**优势：**

- 官方工具，兼容性最好
- 内置 STM32CubeMX 图形化配置
- 一键编译、烧录、调试
- 丰富的示例代码和工程模板

**劣势：**

- 基于 Eclipse，界面相对臃肿
- 对其他平台（ESP32 等）不支持
- 版本更新可能导致工程兼容性问题

### 方案三：VS Code + arm-none-eabi-gcc + CMake/Make

最灵活的方案，适合有一定经验的开发者。

**安装步骤：**

1. 安装 VS Code 和 C/C++ 扩展
2. 安装 [arm-none-eabi-gcc 工具链](https://developer.arm.com/downloads/-/gnu-rm)
3. 安装 [CMake](https://cmake.org/download/) 或使用 Make
4. 安装 [OpenOCD](http://openocd.org/) 用于烧录和调试

```bash
# 验证工具链安装
arm-none-eabi-gcc --version
cmake --version
openocd --version
```

## ESP32 开发环境

### VS Code + ESP-IDF Extension（推荐）

ESP-IDF 是 Espressif 官方提供的开发框架，VS Code 扩展提供了集成的开发体验。

**安装步骤：**

1. 安装 VS Code
2. 在扩展商店中搜索并安装 `ESP-IDF`
3. 打开命令面板（`Ctrl+Shift+P`），搜索 `ESP-IDF: Configure ESP-IDF Extension`
4. 选择 Express 快速配置模式
5. 选择 ESP-IDF 版本（建议选择最新稳定版）
6. 等待 ESP-IDF 工具链和依赖下载完成

**创建第一个项目：**

```bash
# 使用 ESP-IDF 示例模板
idf.py create-project my_project
cd my_project

# 配置目标芯片
idf.py set-target esp32

# 打开配置菜单
idf.py menuconfig

# 编译
idf.py build

# 烧录
idf.py -p /dev/ttyUSB0 flash

# 打开串口监视器
idf.py -p /dev/ttyUSB0 monitor
```

**常用 ESP-IDF 命令：**

```bash
idf.py build              # 编译项目
idf.py flash              # 烧录固件
idf.py monitor            # 串口监视器
idf.py flash monitor      # 烧录并监视
idf.py clean              # 清理构建
idf.py menuconfig         # 打开配置菜单
idf.py size               # 查看固件大小
idf.py set-target esp32s3 # 切换目标芯片
```

### 环境变量配置

ESP-IDF 需要设置环境变量才能正常工作：

```bash
# Windows (PowerShell)
# ESP-IDF 扩展会自动处理，也可手动设置：
# .\export.ps1

# Linux/macOS
source $HOME/esp/esp-idf/export.sh

# 验证环境变量
echo $IDF_PATH
```

## 通用工具

### ST-Link

ST-Link 是 STMicroelectronics 的调试探针，支持 SWD 和 JTAG 接口。

- **ST-Link V2**：最常用的版本，价格低廉
- **ST-Link V3**：支持更高频率和更多接口
- **Nucleo/Discovery 板载**：开发板自带调试器，可直接使用

**安装驱动：**

```bash
# Windows：安装 STM32CubeProgrammer 自带驱动
# Linux：添加 udev 规则
sudo cp /path/to/stlink/config/udev/rules.d/*.rules /etc/udev/rules.d/
sudo udevadm control --reload-rules
```

### J-Link

SEGGER J-Link 是功能更强大的调试探针，支持几乎所有 ARM 内核芯片。

- 支持 JTAG、SWD、cJTAG 接口
- 下载速度更快
- 支持 RTOS 感知调试
- 提供 Ozone、J-Scope 等配套工具

### 串口终端

**PuTTY（Windows）：**

- 下载地址：https://www.putty.org/
- 配置：选择 Serial，输入 COM 端口号，波特率设为 115200

**minicom（Linux）：**

```bash
# 安装
sudo apt install minicom

# 配置（首次使用）
sudo minicom -s

# 连接串口
minicom -D /dev/ttyUSB0 -b 115200
```

**PlatformIO 内置监视器：**

```bash
pio device monitor --baud 115200
```

**推荐串口参数：**

| 参数 | 常用值 |
|------|--------|
| 波特率 | 115200 |
| 数据位 | 8 |
| 停止位 | 1 |
| 校验位 | None |
| 流控 | None |

## Git 基础

嵌入式项目同样需要版本管理。以下是常用的 Git 操作：

```bash
# 初始化仓库
git init
git add .
git commit -m "Initial commit"

# .gitignore 模板（嵌入式项目）
```

**推荐的 `.gitignore` 文件：**

```gitignore
# 构建产物
build/
*.o
*.elf
*.bin
*.hex
*.map

# IDE 文件
.vscode/settings.json
*.launch
Debug/
Release/

# PlatformIO
.pio/
.pioenvs/
.piolibdeps/

# 编译器缓存
*.d
*.lst
```

## VS Code 推荐扩展

| 扩展名 | 用途 |
|--------|------|
| PlatformIO IDE | 嵌入式项目管理（STM32、ESP32 等） |
| ESP-IDF | ESP32 官方开发支持 |
| C/C++ | C/C++ 语言支持、IntelliSense |
| C/C++ Snippets | 常用代码片段 |
| CMake | CMake 语法支持 |
| Cortex-Debug | ARM Cortex-M 调试支持 |
| ARM Assembly | ARM 汇编语法高亮 |
| Serial Monitor | 串口监视器（无需额外工具） |
| GitLens | Git 增强工具 |
| Error Lens | 内联错误提示 |
| Doxygen Documentation Generator | 注释文档生成 |
| Include Autocomplete | 头文件自动补全 |

**安装推荐扩展的命令：**

```bash
code --install-extension platformio.platformio-ide
code --install-extension espressif.esp-idf-extension
code --install-extension ms-vscode.cpptools
code --install-extension marus25.cortex-debug
code --install-extension dan-c-underwood.arm
code --install-extension ms-vscode.cmake-tools
code --install-extension jeff-hykin.better-cpp-syntax
```

## 环境验证清单

完成环境搭建后，逐项验证：

- [ ] arm-none-eabi-gcc 能正常编译（`arm-none-eabi-gcc --version`）
- [ ] PlatformIO 或 STM32CubeIDE 能创建新项目
- [ ] ST-Link / J-Link 驱动已安装，设备管理器中能识别
- [ ] 能成功编译并烧录一个 LED 闪烁程序到开发板
- [ ] 串口终端能正常接收 MCU 输出的调试信息
- [ ] Git 已安装并能正常提交（`git --version`）
- [ ] ESP-IDF 环境变量已设置（`echo $IDF_PATH`）

## 常见问题

**Q: ST-Link 无法识别设备？**
A: 检查接线是否正确（SWDIO、SWCLK、GND），确认驱动已安装，尝试降低 SWD 频率。

**Q: 编译时报 "arm-none-eabi-gcc: not found"？**
A: 检查工具链是否已安装并添加到系统 PATH 环境变量中。

**Q: ESP-IDF 编译速度很慢？**
A: 首次编译较慢属正常现象。可使用 `idf.py build` 的增量编译功能，后续只编译修改部分。

## 相关链接

- [入门指南总览](index.md) - 知识库整体导航
- [学习路线图](roadmap.md) - 分阶段学习计划
- [常用工具链](toolchain.md) - 工具链详细参考
