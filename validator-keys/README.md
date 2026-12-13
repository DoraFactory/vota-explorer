# Vota Explorer · 验证人共识密钥

[查看界面代码 c1136fd](https://github.com/DoraFactory/vota-explorer/commit/c1136fd8eed42318b1c58041ca244ee280bd20e9) · Chrome 157 · 本地构建连接公开 REST 接口

每行读取链上登记的 `consensus_pubkey.@type`。不活跃验证人的标签只表示登记的密钥。展开验证人详情中的「查看完整公钥」，可核对公钥类型和内容。

| 网络 | 核对高度 | 活跃 | 不活跃 |
|---|---:|---|---|
| 主网 | [18678298](https://vota-rest.dorafactory.org/cosmos/base/tendermint/v1beta1/validatorsets/18678298?pagination.limit=200) | 20 个 Ed25519 | 19 个 Ed25519 |
| 测试网 | [16320024](https://vota-testnet-rest.dorafactory.org/cosmos/base/tendermint/v1beta1/validatorsets/16320024?pagination.limit=200) | 13 个 ML-DSA-65 | 12 个 Ed25519、2 个 ML-DSA-65 |

[查看全部 66 个验证人的核对记录](validators.md)

## 测试网 · 不活跃列表里的两种密钥

![测试网 · 不活跃列表里的两种密钥](1.png)

## 主网 · Ed25519

![主网 · Ed25519](2.png)

## 测试网 · ML-DSA-65

![测试网 · ML-DSA-65](3.png)

## 主网 · 桌面端

![主网 · 桌面端](4.png)

## 测试网 · 桌面端

![测试网 · 桌面端](5.png)

## 测试网 · 不活跃验证人

![测试网 · 不活跃验证人](6.png)

## 测试网 · 平板宽度和浅色模式

![测试网 · 平板宽度和浅色模式](7.png)

## 测试网 · 验证人详情

![测试网 · 验证人详情](8.png)

## 主网 · 验证人详情

![主网 · 验证人详情](9.png)
