# Pinned versions of the Helm charts installed by scripts/up.ps1.
# Other pins live next to what they configure:
#   kind node image  -> cluster/kind-config.yaml
#   metrics-server   -> platform/metrics-server/kustomization.yaml
#   MongoDB image    -> apps/splitly/base/mongo.yaml
$EnvoyGatewayVersion = 'v1.10.1'
$CertManagerVersion  = 'v1.21.3'
