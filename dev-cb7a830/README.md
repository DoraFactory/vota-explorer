# Vota Explorer 测试网验收 · 2026-12-13

[打开测试网](https://vota-testnet-explorer.dorafactory.org/doravotatestnet) · [查看提交](https://github.com/DoraFactory/vota-explorer/commit/cb7a8303f0b6052bdc7ae9a61c6813ec7ad9c8be) · [GitHub Actions](https://github.com/DoraFactory/vota-explorer/actions/runs/49082606843)

**已部署，跨链转账待复测。** 构建和部署均通过。公共域名的 [release.json](https://vota-testnet-explorer.dorafactory.org/release.json) 返回本次 dev 提交。构建前本地 44 项测试通过，类型检查通过。部署后再次核对委托人接口、测试网 RPC 和指定高度的 PQCAuth 参数，核验高度为 16,320,285。线上入口引用的 SDK 构建文件 `explorer-3c9b7946.js` 与本地构建的 SHA-256 一致。

使用 Chrome 157 访问公开测试网站点，并通过 Chrome 的触控模拟检查 390 × 844 布局。钱包部分使用 Chrome for Testing、Keplr 0.13.53 和临时空账户。全程未使用个人钱包，未签名或广播交易。未验证商店版 PQC Signer 的注册、轮换或双签。

## IBC 限制

在本次测试环境，网页请求 Ping.pub 注册表失败，独立请求 [注册表](https://registry.ping.pub/_IBC/) 返回 HTTP 403。跨链转账表单显示目的链加载失败。前后两个 Widget 版本都依赖该注册表。

另行读取测试网高度 16,320,270 的 [通道](https://vota-testnet-rest.dorafactory.org/ibc/core/channel/v1/channels)、[连接](https://vota-testnet-rest.dorafactory.org/ibc/core/connection/v1/connections) 和轻客户端状态。所有 transfer 通道与连接均为 OPEN，5 个本地轻客户端均已过期。点击客户端 ID 可查询当前状态，表格记录的是验收时的状态。收发包历史的 10 次页面查询都返回 HTTP 200，包括空结果。

| 通道 | 连接 | 对端 | 客户端 | 状态 |
|---|---|---|---|---|
| channel-0 | connection-0 | osmo-test-5 | [07-tendermint-0](https://vota-testnet-rest.dorafactory.org/ibc/core/client/v1/client_status/07-tendermint-0) | Expired |
| channel-1 | connection-1 | vota-devnet | [07-tendermint-2](https://vota-testnet-rest.dorafactory.org/ibc/core/client/v1/client_status/07-tendermint-2) | Expired |
| channel-2 | connection-2 | vota-acceptance-peer-1 | [07-tendermint-3](https://vota-testnet-rest.dorafactory.org/ibc/core/client/v1/client_status/07-tendermint-3) | Expired |
| channel-5 | connection-3 | osmo-test-5 | [07-tendermint-4](https://vota-testnet-rest.dorafactory.org/ibc/core/client/v1/client_status/07-tendermint-4) | Expired |
| channel-6 | connection-4 | osmo-test-5 | [07-tendermint-5](https://vota-testnet-rest.dorafactory.org/ibc/core/client/v1/client_status/07-tendermint-5) | Expired |

重测条件为注册表能提供对应测试网路径、至少一条目标通道的客户端可用，并核实对端及中继状态。

## 桌面与手机导航

**01**　打开概览，核对最新区块、验证人数量与质押数据。

![桌面与手机导航 1](./01.png)

**02**　切换中文和浅色模式，检查指标与区块卡片。

![桌面与手机导航 2](./02.png)

**03**　缩至手机宽度，打开导航菜单，再逐项切换页面。

![桌面与手机导航 3](./03.png)

**04**　点区块列表，切换交易页签和未来区块。

![桌面与手机导航 4](./04.png)

**05**　打开未来区块，编辑目标高度并跳到已产生的区块。

![桌面与手机导航 5](./05.png)

**06**　用搜索框输入高度，点击前一个和后一个区块。

![桌面与手机导航 6](./06.png)

**07**　由委托人账户的交易历史进入交易详情，再按同一哈希搜索。

![桌面与手机导航 7](./07.png)

## 质押与治理

**08**　打开质押，切换推荐、活跃和不活跃。按验证人地址逐个核对 consensus_pubkey.@type，13 个活跃、14 个不活跃，共 15 个 ML-DSA-65 和 12 个 Ed25519，27 个全部匹配。

![质押与治理 8](./08.png)

**09**　用手机布局查看活跃验证人、密钥类型和质押入口。

![质押与治理 9](./09.png)

**10**　切换不活跃列表，查看另一组密钥标记。

![质押与治理 10](./10.png)

**11**　点击验证人名称，展开完整公钥，与测试网接口核对后收起。

![质押与治理 11](./11.png)

**12**　下滚到委托人排名，加载下一页，点击地址进入账户页。分别使用验证人地址和账户地址搜索。

![质押与治理 12](./12.png)

**13**　查看治理，切换存款期、投票中、已通过、已否决。

![质押与治理 13](./13.png)

**14**　点击已通过提案的编号，阅读内容并关闭弹窗。

![质押与治理 14](./14.png)

## PQCAuth 与钱包

**15**　用手机布局打开 PQCAuth，查看开户流程和备份说明。

![PQCAuth 与钱包 15](./15.png)

**16**　展开帮助并检查未安装目标扩展时的提示。

![PQCAuth 与钱包 16](./16.png)

**17**　打开连接钱包面板并选择 Keplr。

![PQCAuth 与钱包 17](./17.png)

**18**　新钱包尚未添加网络。点击连接面板的齿轮，核对 vota-testnet 参数，在 Keplr 中批准添加网络，再返回连接。

![PQCAuth 与钱包 18](./18.png)

**19**　连接临时账户，点击刷新状态。链上尚无此账户，页面提示先接收测试币。测试结束后断开连接。

![PQCAuth 与钱包 19](./19.png)

**20**　从账户页面打开普通转账表单，停在填写阶段。

![PQCAuth 与钱包 20](./20.png)

**21**　从活跃列表点击质押，核对预选验证人。

![PQCAuth 与钱包 21](./21.png)

**22**　从账户页点击跨链转账，复现目的链加载失败。

![PQCAuth 与钱包 22](./22.png)

## 更多菜单

**23**　打开 IBC，切换按 ID 查询，依次查询连接 0 至 4，并检查转账通道的收发包历史。

![更多菜单 23](./23.png)

**24**　在在线率页面切换区块和整体，输入验证人名称筛选。

![更多菜单 24](./24.png)

**25**　在自定义页选择验证人，点击添加，核对本地关注列表。

![更多菜单 25](./25.png)

**26**　打开共识引擎，点击更新，核对 RPC 返回的高度与轮次。

![更多菜单 26](./26.png)

**27**　打开参数页，核对链 ID 和链上参数。

![更多菜单 27](./27.png)

**28**　打开资产供应量，查看代币列表。

![更多菜单 28](./28.png)

**29**　打开状态同步页面，核对页面内容。

![更多菜单 29](./29.png)

**30**　打开账户管理，输入公开地址，查看导入预览后关闭。

![更多菜单 30](./30.png)

**31**　打开资产组合，将显示货币切换为 CNY。

![更多菜单 31](./31.png)
