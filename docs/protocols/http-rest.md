# HTTP/REST

<span class="status-tag ai-draft">AI 草稿</span>

> 一句话理解：HTTP/REST 是 Web 的基础协议，在 IoT 中用于设备配置、API 调用和数据查询。

## 它解决什么问题？

虽然 MQTT 是 IoT 设备数据上报的首选，但在很多场景中设备仍然需要使用 HTTP/REST：设备初次配置时需要提供 Web 管理界面；需要调用第三方云服务的 REST API；需要下载固件或文件；需要与传统的 Web 后端集成。HTTP（HyperText Transfer Protocol）是无状态的请求-响应协议，REST（Representational State Transfer）是一种基于 HTTP 的 API 设计风格，使用 URL 表示资源，HTTP 方法（GET/POST/PUT/DELETE）表示操作。

HTTP 的优势在于生态成熟：几乎所有云服务都提供 REST API，所有编程语言都有 HTTP 客户端库，浏览器原生支持。HTTP 还支持缓存、内容协商、认证授权等丰富的特性。

在嵌入式中，HTTP 通常跑在 lwIP 等轻量级 TCP/IP 协议栈上。设备作为 HTTP 客户端调用云端 API，或者作为 HTTP 服务器提供设备管理页面。需要注意的是 HTTP 的开销比 MQTT 大得多（每次请求都有完整的 HTTP 头），不适合高频小数据上报。

## 嵌入式常见场景

- **设备 Web 配置页面**：ESP32 等芯片启动 HTTP 服务器，提供 Web 页面让用户配置 WiFi、MQTT 地址、传感器参数等。用户通过浏览器访问设备 IP 即可配置。
- **调用云端 REST API**：设备通过 HTTP POST 请求将数据发送到云平台的 REST 接口，或通过 GET 请求查询配置。
- **OTA 固件下载**：设备通过 HTTP GET 从服务器下载固件文件，配合断点续传实现可靠的固件升级。

## 最小代码/电路示例

### HTTP 请求/响应格式

```
请求:
GET /api/sensors/001 HTTP/1.1
Host: api.example.com
Authorization: Bearer token123
Accept: application/json

响应:
HTTP/1.1 200 OK
Content-Type: application/json
Content-Length: 42

{"temperature":25.6,"humidity":60.2}
```

### REST API 设计示例

```
GET    /api/devices              → 获取设备列表
GET    /api/devices/001          → 获取设备 001 详情
POST   /api/devices              → 创建新设备
PUT    /api/devices/001          → 更新设备 001 信息
DELETE /api/devices/001          → 删除设备 001
GET    /api/devices/001/data     → 获取设备 001 的数据
POST   /api/devices/001/command  → 向设备 001 发送命令
```

### ESP32 HTTP 客户端示例

```c
#include "esp_http_client.h"

// HTTP GET 请求示例
void http_get_sensor_data(void) {
    esp_http_client_config_t config = {
        .url = "http://api.example.com/api/sensors/001",
    };
    esp_http_client_handle_t client = esp_http_client_init(&config);

    // 设置请求头
    esp_http_client_set_header(client, "Accept", "application/json");
    esp_http_client_set_header(client, "Authorization", "Bearer mytoken");

    // 执行 GET 请求
    esp_err_t err = esp_http_client_perform(client);
    if (err == ESP_OK) {
        int status = esp_http_client_get_status_code(client);
        int content_length = esp_http_client_get_content_length(client);
        ESP_LOGI("HTTP", "Status: %d, Content-Length: %d", status, content_length);

        // 读取响应体
        char buffer[512];
        int read_len = esp_http_client_read(client, buffer, sizeof(buffer) - 1);
        buffer[read_len] = '\0';
        ESP_LOGI("HTTP", "Response: %s", buffer);
    }
    esp_http_client_cleanup(client);
}

// HTTP POST 请求示例（上报数据）
void http_post_sensor_data(float temp, float humi) {
    char post_data[128];
    snprintf(post_data, sizeof(post_data),
             "{\"temp\":%.1f,\"humi\":%.1f}", temp, humi);

    esp_http_client_config_t config = {
        .url = "http://api.example.com/api/sensors/data",
        .method = HTTP_METHOD_POST,
    };
    esp_http_client_handle_t client = esp_http_client_init(&config);

    esp_http_client_set_header(client, "Content-Type", "application/json");
    esp_http_client_set_post_field(client, post_data, strlen(post_data));

    esp_http_client_perform(client);
    esp_http_client_cleanup(client);
}
```

## 常见错误

1. **HTTP 头过大**：嵌入式设备的内存有限，如果 HTTP 响应头过大（包含大量 Cookie、自定义头），可能导致缓冲区溢出。应限制接收缓冲区大小，或使用 chunked 传输。
2. **不处理 HTTP 状态码**：只检查请求是否成功（ESP_OK），不检查 HTTP 状态码（200/404/500）。应根据状态码做不同的错误处理。
3. **HTTPS 证书问题**：使用 HTTPS 时，如果不对服务器证书做验证（跳过证书检查），存在中间人攻击风险。但在嵌入式中管理证书链很复杂，需要定期更新 CA 证书。
4. **Keep-Alive 处理不当**：HTTP/1.1 默认使用 Keep-Alive，但嵌入式设备的 TCP 连接资源有限，长时间保持连接可能耗尽资源。应在请求完成后及时关闭连接。
5. **超时设置不合理**：网络不稳定时，没有设置超时会导致设备阻塞在 HTTP 请求上。应设置合理的连接超时和数据超时。

## 调试方法

- **Postman 测试 API**：先用 Postman 或 curl 在电脑上测试 REST API，确认接口正确后再移植到嵌入式代码。
- **Wireshark 抓包**：抓取 HTTP 请求和响应的完整报文，分析请求头、响应头、状态码、响应体。
- **设备端日志**：打印 HTTP 请求的 URL、方法、头信息、响应状态码和响应体，便于定位问题。
- **在线 HTTP 测试工具**：使用 webhook.site、httpbin.org 等服务测试设备的 HTTP 请求是否正确。

## 面试问题

**Q1：HTTP 和 MQTT 在 IoT 中各适合什么场景？**

A：HTTP 适合请求-响应场景：API 调用、配置管理、文件下载、Web 界面。优点是生态成熟、无状态、易于调试；缺点是开销大、不支持推送、每次连接都有 TCP 握手开销。MQTT 适合发布-订阅场景：传感器数据上报、设备控制、实时通知。优点是轻量、支持推送、支持离线消息；缺点是需要 Broker、调试不如 HTTP 直观。实际项目中两者常配合使用：MQTT 负责实时数据，HTTP 负责配置和 API。

**Q2：REST API 的 PUT 和 PATCH 有什么区别？**

A：PUT 是全量更新：发送完整的资源数据替换服务器上的资源。如果某些字段不发送，这些字段会被置空或默认值。PATCH 是部分更新：只发送需要修改的字段，其他字段保持不变。在嵌入式场景中，设备更新配置时 PATCH 更实用——只需发送修改的参数，不需要先 GET 获取完整配置再 PUT 回去。

**Q3：嵌入式设备使用 HTTPS 有哪些挑战？如何解决？**

A：挑战：1）TLS 握手需要较多计算资源和时间。2）证书管理复杂（CA 证书需要存储和更新）。3）内存占用大（TLS 会话需要几 KB 到几十 KB）。解决方案：1）使用硬件加密加速器（如 STM32 的 CRYP）。2）预置 CA 证书，支持 OTA 更新证书。3）使用 mbedTLS 等轻量级 TLS 库，裁剪不需要的加密算法。4）复用 TLS 会话（Session Resumption）减少握手开销。

## 相关链接

- [MQTT](mqtt.md) - IoT 设备数据上报的首选协议
- [WiFi](wifi.md) - HTTP 的常见传输层
- [通信协议总览](index.md)
