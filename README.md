# v4

## Kubernetes学習メモ: localhost:5000にアクセスできなかった件（2026-08-09）

docker-composeでは動いていたアプリをKubernetesに移行した際に `http://localhost:5000` にアクセスできなくなった際の調査・修正の記録。

### 症状

ブラウザ・curl から `http://localhost:5000` にアクセスできない。

### 原因1: ServiceのselectorとPodのラベルが不一致

`backend-service.yaml` の `selector` が `backend-deployment.yaml` の Pod ラベルと一致していなかった。

```yaml
# backend-deployment.yaml
metadata:
  labels:
    app: backend      # Podのラベル

# backend-service.yaml（修正前）
spec:
  selector:
    app.kubernetes.io/name: backend   # ← 一致しないので Endpoints が空になる
```

Serviceのselectorが一致しないと、Podが正常に `Running` していても Service の Endpoints が空になり、port-forward・NodePort・Ingressのどの方法でもPodにトラフィックが届かない。

**確認方法（覚えておくと便利）:**
```
kubectl get endpoints <service名>
```
`<none>` が返ってきたら、まずselectorとPodラベルの不一致を疑う。

### 原因2: ClusterIPはブラウザから直接アクセスできない

`type` を指定しないServiceはデフォルトで `ClusterIP` になり、クラスタ内部専用。ホスト（ブラウザ）からアクセスするには `kubectl port-forward` などでトンネルを張る必要がある。

```
kubectl port-forward svc/backend-service 5000:5000
```

docker-composeの `ports: "5000:5000"` のように自動でホストに公開されるわけではない、という点がdocker-composeとの大きな違い。

### 原因3: DB接続先ホスト名がk8sのDNSと不一致

アプリコード（`db.js`）に `postgres://...@db:5432/tasks` とホスト名 `db` がハードコードされていたが、これはdocker-composeのサービス名に由来するもの。Kubernetes上のDB用Serviceの名前は `db-service` であり、k8sのDNSは **Serviceの `metadata.name`** で名前解決するため、`db` という名前は存在せず `getaddrinfo EAI_AGAIN db` エラーになっていた。

**対応:** 接続情報をソースコードにハードコードせず、環境変数から組み立てる形に変更。
- `backend-configmap.yaml` を新規作成し、`DB_HOST=db-service` など非機密情報を定義
- 既存の `db-secret`（POSTGRES_USER/PASSWORD/DB）を `backend-deployment.yaml` にも `envFrom` で追加
- `db.js` は `process.env` から接続文字列を組み立てるように変更

### 学習ポイント: `kubectl apply` だけでは新しいDockerイメージが反映されないことがある

Kubernetesは **Deploymentのspec（YAMLの中身）に差分があるか** だけを見てPodの再作成（ローリングアップデート）を判断する。そのため:

- YAMLのspec自体を変更した（image tag更新、env追加、replicas変更など）→ `kubectl apply` だけで自動的にrolloutが始まる
- YAMLは変えず、**同じタグ**（例: `:latest`）のイメージの中身だけ差し替えた → specに差分がないため `apply` しても古いPodのまま反映されない

後者のケースでは明示的に再作成をトリガーする必要がある:

```
kubectl rollout restart deployment/<deployment名>
kubectl rollout status deployment/<deployment名>
```

`rollout restart` はPodテンプレートに再起動時刻のannotationを書き込むことで強制的に新しいPodへのローリングアップデートを走らせる仕組み。`replicas` 分のPodを一気に落とさず1台ずつ入れ替えるため、無停止で更新できる。

副作用として、`kubectl port-forward svc/...` は特定のPod IPに固定されるため、rolloutでPodが総入れ替えされるとport-forwardが切断される。更新後は張り直しが必要。

### トラブルシュートの基本フロー

1. `kubectl get pods -o wide` — Pod自体が `Running` か確認（Pod側の問題かの切り分け）
2. `kubectl get endpoints <service名>` — Serviceの転送先が登録されているか確認（`<none>` ならselector不一致を疑う）
3. `kubectl describe svc <service名>` / `kubectl describe deployment <deployment名>` — 詳細確認
4. `kubectl logs deployment/<deployment名>` — アプリ内部のエラー（DB接続エラー等）を確認
5. 修正後は `kubectl get endpoints` や `kubectl logs` で再確認、必要なら `kubectl port-forward` でブラウザ疎通確認
