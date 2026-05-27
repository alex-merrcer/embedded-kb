# volatile/const/static 速记卡

<span class="status-tag ai-draft">AI 草稿</span>

## 核心概念

**volatile** - 告诉编译器"这个变量可能被意外修改，不要优化对它的读写"
- 每次访问都必须从内存重新读取，不能使用寄存器缓存
- 用于：硬件寄存器、中断共享变量、多线程共享标志

**const** - 告诉编译器"这个值不能被修改"
- 编译器会检查是否有写入操作，报错防止意外修改
- 用于：ROM 数据、查找表、函数参数保护

**static** - 限制作用域或延长生命周期
- 函数内：变量生命周期延长到程序结束，但作用域不变（局部静态变量）
- 函数外：符号仅在本文件可见（内部链接）

## 速记要点

- `volatile` 解决的是"编译器优化"问题，不是"线程安全"问题
- `const int *p` = 指向常量的指针（数据不可变）
- `int *const p` = 常量指针（指针不可变）
- `const int *const p` = 两者都不可变
- `static` 在文件作用域 = 内部链接，在函数作用域 = 持久存储
- `volatile` 和 `const` 可以同时使用：`volatile const uint32_t *reg` 表示"只读的硬件寄存器"

## 常见陷阱

- **volatile 不是原子操作**：`volatile int flag; flag++` 仍然不是原子的，需要额外保护
- **const 不等于只读内存**：C 语言中可以通过指针强制转换绕过 const，真正的只读需要硬件支持（MPU/Flash）
- **static 局部变量不是线程安全的**：多线程/中断访问 static 局部变量时需要同步机制
