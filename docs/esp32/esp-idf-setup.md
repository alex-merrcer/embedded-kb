# ESP-IDF 开发环境

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：ESP-IDF 是乐鑫官方的 IoT 开发框架，提供了从工具链、驱动库到构建系统的完整开发环境，是 ESP32 开发的事实标准。

## 它解决什么问题？

裸机开发 ESP32 需要自己处理编译器配置、链接脚本、外设驱动、Wi-Fi/BLE 协议栈等大量底层工作。ESP-IDF（Espressif IoT Development Framework）封装了这些复杂性，提供统一的 CMake 构建系统、menuconfig 配置界面、丰富的驱动组件和完善的文档，让开发者专注于业务逻辑而非底层细节。

ESP-IDF 还内置了 FreeRTOS、lwIP 网络栈、mbedTLS 加密库等关键组件，经过乐鑫官方优化和测试，比开发者自行集成更加稳定可靠。

## 嵌入式常见场景

1. **新项目初始化**：从零开始创建 ESP32 项目，配置工具链、选择目标芯片、设置分区表和组件依赖。
2. **多组件管理**：通过 ESP-IDF 的组件管理器（idf_component.yml）引入第三方库，如 MQTT 客户端、显示驱动等。
3. **固件配置调优**：通过 menuconfig 调整 Wi-Fi 缓冲区数量、FreeRTOS tick 频率、日志级别等系统参数。

## 安装步骤

### Linux / macOS

```bash
# 1. 安装依赖
sudo apt-get install git wget flex bison gperf python3 python3-pip \
    python3-venv cmake ninja-build ccache libffi-dev libssl-dev \
    dfu-util libusb-1.0-0

# 2. 克隆 ESP-IDF（以 v5.2 为例）
mkdir -p ~/esp && cd ~/esp
git clone -b v5.2 --recursive https://github.com/espressif/esp-idf.git

# 3. 安装工具链
cd esp-idf
./install.sh esp32s3  # 选择目标芯片

# 4. 设置环境变量
. ./export.sh
```

### Windows

```powershell
# 1. 下载 ESP-IDF Tools Installer
# https://dl.espressif.com/dl/idf-installer/esp-idf-tools-setup-offline-x.x.exe

# 2. 安装完成后打开 ESP-IDF Command Prompt
# 3. 验证安装
idf.py --version
```

## 项目结构

```
my_project/
├── CMakeLists.txt          # 项目根 CMake 文件
├── sdkconfig               # menuconfig 生成的配置
├── partitions.csv          # 分区表（可选）
├── main/
│   ├── CMakeLists.txt      # main 组件 CMake
│   └── main.c              # 入口 app_main()
└── components/             # 自定义组件（可选）
    └── my_driver/
        ├── CMakeLists.txt
        ├── include/
        └── my_driver.c
```

## 常用命令

```bash
# 设置目标芯片
idf.py set-target esp32s3

# 打开配置菜单
idf.py menuconfig

# 编译
idf.py build

# 烧录（自动检测串口）
idf.py -p /dev/ttyUSB0 flash

# 打开串口监视器
idf.py -p /dev/ttyUSB0 monitor

# 编译 + 烧录 + 监视 一条龙
idf.py -p /dev/ttyUSB0 flash monitor

# 清理构建
idf.py fullclean

# 查看组件依赖树
idf.py show-dependencies
```

## 最小代码示例

```c
// main/CMakeLists.txt
idf_component_register(SRCS "main.c"
                       INCLUDE_DIRS ".")

// main/main.c
#include <stdio.h>
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

static const char *TAG = "app";

void app_main(void)
{
    ESP_LOGI(TAG, "Hello ESP-IDF v%s", esp_get_idf_version());

    // 系统信息
    ESP_LOGI(TAG, "Free heap: %lu bytes", esp_get_free_heap_size());

    while (1) {
        vTaskDelay(pdMS_TO_TICKS(5000));
    }
}
```

```cmake
# 项目根 CMakeLists.txt
cmake_minimum_required(VERSION 3.16)
include($ENV{IDF_PATH}/tools/cmake/project.cmake)
project(my_project)
```

## 常见错误

1. **忘记设置环境变量**：每次打开新终端需要运行 `. ./export.sh`（Linux）或使用 ESP-IDF Command Prompt（Windows），否则找不到 `idf.py`。
2. **SDK 版本与文档不匹配**：ESP-IDF 各版本 API 变化较大，务必使用与项目版本对应的文档。
3. **menuconfig 修改后未重新编译**：部分配置变更需要 `idf.py fullclean` 后重新编译才能生效。
4. **串口权限不足（Linux）**：需要将用户加入 `dialout` 组：`sudo usermod -a -G dialout $USER`。
5. **子模块未递归克隆**：ESP-IDF 依赖大量 git 子模块，克隆时必须使用 `--recursive`，否则编译报错。

## 调试方法

- `idf.py monitor` 内置 panic handler 解析，崩溃时自动将地址转为源码行号。
- 使用 `idf.py size` 和 `idf.py size-components` 分析固件大小分布。
- 配置 `CONFIG_COMPILER_OPTIMIZATION_DEBUG` 在调试时禁用优化。
- 使用 OpenOCD + JTAG 进行硬件断点调试（`idf.py openocd`）。

## 面试问题

1. **ESP-IDF 的构建系统是基于什么？如何管理组件依赖？**
   基于 CMake，通过顶层 `project.cmake` 引入构建框架，组件通过 `idf_component_register()` 注册，ESP-IDF 自动处理依赖顺序和链接。

2. **menuconfig 的配置是如何生效的？**
   menuconfig 将选项保存到 `sdkconfig` 文件，构建系统将其转为 `sdkconfig.h` 头文件中的宏定义，代码通过 `#if CONFIG_xxx` 使用。

3. **如何在 ESP-IDF 中引入第三方组件？**
   两种方式：一是在 `idf_component.yml` 中声明依赖（从组件注册表下载），二是将组件源码放入 `components/` 目录。

## 相关链接

- [ESP-IDF 编程指南](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/)
- [ESP-IDF GitHub 仓库](https://github.com/espressif/esp-idf)
- [ESP-IDF 组件注册表](https://components.espressif.com/)
