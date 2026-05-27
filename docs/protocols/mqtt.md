# MQTT

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：MQTT 是轻量级的发布/订阅消息协议，是物联网设备与云端通信的事实标准。

## 它解决什么问题？

物联网设备需要将数据发送到云端，也需要接收云端的控制指令。如果每个设备都直接和服务器建立 HTTP 连接，在大量设备并发时服务器压力巨大，且 HTTP 的请求-响应模式不适合设备的异步通信特性。MQTT（Message Queuing Telemetry Transport）采用发布/订阅模式：设备（发布者）将消息发送到指定的"主题"（Topic），订阅了该主题的客户端（如手机 APP、云端服务）自动收到消息。中间的 MQTT Broker 负责消息路由。

MQTT 的设计目标是轻量、高效、可靠。固定报头只有 2 字节，支持三种 QoS 级别（0/1/2）保证消息传递，支持遗嘱消息（Will Message）处理设备异常断线。MQTT 5.0 还增加了共享订阅、消息过期、用户属性等特性。

在嵌入式中，MQTT 通常跑在 TCP/IP 上（端口 1883，加密用 8883）。设备通过 WiFi、4G、以太网等链路连接到 Broker。典型的数据流：传感器数据从设备 -> Broker -> 云端数据库；控制指令从手机 APP -> Broker -> 设备。

## 嵌入式常见场景

- **传感器数据上报**：温湿度、PM2.5、CO2 等传感器每隔几秒/分钟通过 MQTT 发布到 `sensor/room1/temperature` 等主题，云端服务订阅这些主题并存储到数据库。
- **设备远程控制**：手机 APP 发布控制消息到 `device/light001/command`，智能灯泡订阅该主题，收到 `{"state":"on"}` 后执行开灯操作。
- **OTA 固件升级**：云端发布新固件的下载 URL 到 `device/{id}/ota`，设备订阅后下载并升级固件。

## 最小代码/电路示例

### MQTT 发布/订阅模型

```
┌──────────┐    发布: sensor/temp    ┌──────────┐
│ 温度传感器 │────────────────────→│          │
└──────────┘    topic: sensor/temp  │  MQTT    │
                                    │  Broker  │
┌──────────┐    订阅: sensor/temp   │          │
│ 云端服务  │←────────────────────│          │
└──────────┘                       └──────────┘
┌──────────┐    订阅: device/#      │          │
│ 手机 APP  │←────────────────────│          │
└──────────┘    发布: device/cmd    │          │
              ────────────────────→│          │
┌──────────┐    订阅: device/cmd    │          │
│ 智能灯泡  │←────────────────────│          │
└──────────┘                       └──────────┘
```

### MQTT QoS 级别

```
QoS 0 (最多一次):  发了就不管，可能丢消息    ← 传感器数据
QoS 1 (至少一次):  保证到达，可能重复        ← 控制指令
QoS 2 (恰好一次):  保证到达且不重复          ← 计费/交易
```

### ESP32 MQTT 示例 (ESP-IDF)

```c
#include "mqtt_client.h"

esp_mqtt_client_handle_t client;

void mqtt_event_handler(void *args, esp_event_base_t base,
                        int32_t event_id, void *event_data) {
    esp_mqtt_event_handle_t event = event_data;

    switch (event->event_id) {
        case MQTT_EVENT_CONNECTED:
            ESP_LOGI("MQTT", "Connected to broker");
            // 订阅控制主题
            esp_mqtt_client_subscribe(client, "device/light001/cmd", 1);
            break;
        case MQTT_EVENT_DATA:
            ESP_LOGI("MQTT", "Received: topic=%.*s data=%.*s",
                     event->topic_len, event->topic,
                     event->data_len, event->data);
            // 解析并执行控制命令
            handle_command(event->data, event->data_len);
            break;
        case MQTT_EVENT_DISCONNECTED:
            ESP_LOGW("MQTT", "Disconnected from broker");
            break;
        case MQTT_EVENT_ERROR:
            ESP_LOGE("MQTT", "MQTT error");
            break;
        default:
            break;
    }
}

void mqtt_init(void) {
    esp_mqtt_client_config_t mqtt_cfg = {
        .broker.address.uri = "mqtt://broker.example.com:1883",
        .credentials.username = "device001",
        .credentials.authentication.password = "password123",
    };
    client = esp_mqtt_client_init(&mqtt_cfg);
    esp_mqtt_client_register_event(client, ESP_EVENT_ANY_ID,
                                   mqtt_event_handler, NULL);
    esp_mqtt_client_start(client);
}

// 发布传感器数据
void mqtt_publish_sensor(float temp, float humi) {
    char payload[64];
    snprintf(payload, sizeof(payload),
             "{\"temp\":%.1f,\"humi\":%.1f}", temp, humi);
    esp_mqtt_client_publish(client, "sensor/room1/data",
                            payload, 0, 1, 0);
}
```

## 常见错误

1. **Client ID 冲突**：MQTT 要求每个客户端有唯一的 Client ID。如果两个设备使用相同的 Client ID，后连接的会把先连接的踢下线。应使用设备唯一标识（如 MAC 地址）作为 Client ID。
2. **Keep Alive 超时**：MQTT 的 Keep Alive 机制要求客户端在指定间隔内发送 PINGREQ。如果设备处理耗时任务（如 OTA 升级）导致未能及时发送心跳，Broker 会断开连接。应在耗时任务中手动发送心跳。
3. **QoS 选择不当**：传感器数据用 QoS 0（允许偶尔丢包）没问题，但控制指令用 QoS 0 可能导致指令丢失。应根据业务重要性选择合适的 QoS。
4. **Topic 设计不合理**：Topic 层级设计不好会导致订阅困难。例如用 `device001_sensor_temperature` 代替 `device/001/sensor/temperature`，就无法使用通配符 `device/+/sensor/#` 批量订阅。
5. **不处理重连**：网络断开后 Broker 会触发遗嘱消息，设备应在断线后自动重连。需要实现指数退避的重连策略，避免频繁重连冲击 Broker。

## 调试方法

- **MQTT 客户端工具**：使用 MQTT.fx、MQTTX、mosquitto_sub/pub 等工具手动订阅/发布消息，验证 Broker 和 Topic 是否正常。
- **Broker 日志**：EMQX、Mosquitto 等 Broker 有详细的连接、订阅、消息日志，可以追踪消息流转。
- **消息追踪**：MQTT 5.0 支持用户属性（User Properties），可以在消息中添加设备 ID、时间戳等信息用于追踪。
- **网络抓包**：使用 Wireshark 抓取 MQTT 数据包，分析 CONNECT/PUBLISH/SUBSCRIBE 等报文。

## 面试问题

**Q1：MQTT 的发布/订阅模式和 HTTP 的请求/响应模式有什么区别？各适合什么场景？**

A：发布/订阅是异步解耦的：发布者不需要知道谁在接收，订阅者不需要知道谁在发送，Broker 负责路由。适合一对多、设备与云端双向通信的 IoT 场景。请求/响应是同步的：客户端发送请求，服务器返回响应。适合 Web API、配置查询等需要即时响应的场景。MQTT 优势：低开销（2 字节固定头）、支持离线消息、天然支持推送；HTTP 优势：无状态、缓存友好、浏览器原生支持。

**Q2：MQTT 的遗嘱消息（Will Message）是什么？怎么用？**

A：遗嘱消息是客户端在 CONNECT 报文中预先设定的消息。如果客户端异常断线（网络中断、设备崩溃），Broker 会自动发布遗嘱消息到指定 Topic。典型用法：设备设定遗嘱消息为 `{"status":"offline"}` 到 `device/001/status`，正常运行时定期发布 `{"status":"online"}`。这样订阅者可以通过状态主题知道设备是否在线。

**Q3：如何设计 MQTT Topic？**

A：原则：1）层次清晰：`{设备类型}/{设备ID}/{数据类型}`，如 `sensor/001/temperature`。2）避免以 `/` 开头或结尾。3）使用通配符友好的设计：`+` 匹配单层，`#` 匹配多层。4）避免在 Topic 中使用特殊字符和中文。5）考虑权限控制：不同用户/设备有不同的订阅/发布权限，Topic 设计要便于 ACL 规则匹配。

## 相关链接

- [HTTP/REST](http-rest.md) - 另一种云端通信方式
- [WiFi](wifi.md) - MQTT 的常见传输层
- [通信协议总览](index.md)
