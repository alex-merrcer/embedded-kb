# GPIO 与 ADC

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：GPIO 是嵌入式最基础的外设接口，用于数字电平控制；ADC 将模拟电压转换为数字值，两者配合完成传感器读取和执行器控制。

## 它解决什么问题？

嵌入式系统需要与外部世界交互：读取按钮状态、点亮 LED、采集传感器的模拟信号。GPIO 提供数字输入/输出能力，可以检测高低电平或输出控制信号。ADC（模数转换器）则将连续的模拟电压离散化为数字值，让微控制器能够理解温度、光照、电压等模拟量。

ESP32 系列的 ADC 硬件具有多通道、可配置衰减和校准功能，相比简单 MCU 的 ADC 精度更高，但使用也更复杂，需要理解衰减配置和校准流程才能获得准确的读数。

## 嵌入式常见场景

1. **LED 和继电器控制**：通过 GPIO 输出高低电平控制 LED 亮灭或继电器通断。
2. **按键和开关检测**：GPIO 输入模式配合上拉/下拉电阻读取机械按键状态。
3. **电池电压监测**：ADC 读取分压后的电池电压，判断剩余电量。
4. **光敏/温度传感器采集**：ADC 读取光敏电阻或 NTC 热敏电阻的电压变化。

## 最小代码示例

### GPIO 输出 - LED 闪烁

```c
#include "driver/gpio.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

#define LED_GPIO GPIO_NUM_2

void app_main(void)
{
    gpio_config_t io_conf = {
        .pin_bit_mask = (1ULL << LED_GPIO),
        .mode = GPIO_MODE_OUTPUT,
        .pull_up_en = GPIO_PULLUP_DISABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type = GPIO_INTR_DISABLE,
    };
    gpio_config(&io_conf);

    while (1) {
        gpio_set_level(LED_GPIO, 1);
        vTaskDelay(pdMS_TO_TICKS(500));
        gpio_set_level(LED_GPIO, 0);
        vTaskDelay(pdMS_TO_TICKS(500));
    }
}
```

### GPIO 输入 - 按键检测

```c
#include "driver/gpio.h"
#include "esp_log.h"

#define BTN_GPIO GPIO_NUM_0

static const char *TAG = "gpio";

void app_main(void)
{
    gpio_config_t io_conf = {
        .pin_bit_mask = (1ULL << BTN_GPIO),
        .mode = GPIO_MODE_INPUT,
        .pull_up_en = GPIO_PULLUP_ENABLE,
        .pull_down_en = GPIO_PULLDOWN_DISABLE,
        .intr_type = GPIO_INTR_DISABLE,
    };
    gpio_config(&io_conf);

    while (1) {
        int level = gpio_get_level(BTN_GPIO);
        ESP_LOGI(TAG, "Button state: %d", level);
        vTaskDelay(pdMS_TO_TICKS(200));
    }
}
```

### ADC 读取模拟值

```c
#include "esp_adc/adc_oneshot.h"
#include "esp_adc/adc_cali.h"
#include "esp_adc/adc_cali_scheme.h"
#include "esp_log.h"

static const char *TAG = "adc";

void app_main(void)
{
    // 初始化 ADC 单次转换句柄
    adc_oneshot_unit_handle_t adc1_handle;
    adc_oneshot_unit_init_cfg_t init_cfg = {
        .unit_id = ADC_UNIT_1,
    };
    adc_oneshot_new_unit(&init_cfg, &adc1_handle);

    // 配置 ADC 通道
    adc_oneshot_chan_cfg_t chan_cfg = {
        .atten = ADC_ATTEN_DB_12,    // 12dB 衰减，量程约 0-3.1V
        .bitwidth = ADC_BITWIDTH_12,  // 12 位分辨率
    };
    adc_oneshot_config_channel(adc1_handle, ADC_CHANNEL_0, &chan_cfg);

    // 校准
    adc_cali_handle_t cali_handle = NULL;
    adc_cali_curve_fitting_config_t cali_config = {
        .unit_id = ADC_UNIT_1,
        .atten = ADC_ATTEN_DB_12,
        .bitwidth = ADC_BITWIDTH_12,
    };
    adc_cali_create_scheme_curve_fitting(&cali_config, &cali_handle);

    // 读取并校准
    int raw, voltage;
    while (1) {
        adc_oneshot_read(adc1_handle, ADC_CHANNEL_0, &raw);
        adc_cali_raw_to_voltage(cali_handle, raw, &voltage);
        ESP_LOGI(TAG, "Raw: %d, Voltage: %d mV", raw, voltage);
        vTaskDelay(pdMS_TO_TICKS(1000));
    }
}
```

## 常见错误

1. **GPIO 编号与开发板丝印不一致**：开发板上的 D2、D4 等标注是板级编号，不是 ESP32 的 GPIO 编号，需查阅开发板原理图。
2. **ADC2 与 Wi-Fi 冲突**：ESP32 的 ADC2 在 Wi-Fi 开启时不可用，必须使用 ADC1 通道（GPIO32-39）。
3. **未配置衰减就读 ADC**：默认衰减为 0dB（量程约 0-1.1V），超过此范围的电压读数会饱和，必须根据实际电压范围配置衰减。
4. **浮空输入引脚**：未接外部上下拉电阻的输入引脚处于浮空状态，读取值随机跳变。
5. **用 GPIO34-39 做输出**：GPIO34-39 只能做输入，不支持输出功能。

## 调试方法

- 用万用表测量 ADC 输入引脚的实际电压，与软件读数对比验证校准是否正确。
- 使用 `adc_oneshot_read()` 的返回值检查是否配置错误（如使用了被占用的通道）。
- 配置 `CONFIG_ADC_SUPPRESS_WARNINGS` 或查看日志中的 ADC 警告信息。
- 用示波器观察 GPIO 输出波形，确认时序和电平是否符合预期。

## 面试问题

1. **ESP32 的 ADC 有哪些衰减档位？量程分别是多少？**
   0dB（0-1.1V）、2.5dB（0-1.5V）、6dB（0-2.2V）、12dB（0-3.1V），具体值取决于芯片型号和校准方案。

2. **为什么 ADC2 在 Wi-Fi 开启时不能用？**
   ADC2 的硬件资源被 Wi-Fi 射频模块共享，ESP-IDF 文档明确建议在需要 Wi-Fi 的场景下使用 ADC1。

3. **GPIO 的 pull-up 和 pull-down 电阻是内部还是外部的？值是多少？**
   ESP32 内部提供弱上拉和下拉电阻，典型值约为 45K 欧姆，适合轻负载场景，高精度场景建议使用外部电阻。

## 相关链接

- [ESP-IDF GPIO 驱动文档](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/api-reference/peripherals/gpio.html)
- [ESP-IDF ADC oneshot 驱动文档](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/api-reference/peripherals/adc_oneshot.html)
- [ESP-IDF ADC 校准文档](https://docs.espressif.com/projects/esp-idf/zh_CN/latest/esp32/api-reference/peripherals/adc_calibration.html)
