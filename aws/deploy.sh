#!/usr/bin/env bash
set -euo pipefail

# GreenTree AWS One-Command Deploy (ECS Fargate + S3 + EFS + Secrets Manager + SES + ALB)
# Prerequisites: aws CLI v2 configured, Docker running.
# Usage:
#   AWS_REGION=eu-west-2 \
#   DOMAIN_NAME="app.yourdomain.co.uk" \
#   CERT_ARN="arn:aws:acm:eu-west-2:123456789012:certificate/..." \
#   SES_FROM="GreenTree <noreply@yourdomain.co.uk>" \
#   API_KEY="your-secret" \
#   ./aws/deploy.sh
#
# Parameter preservation:
#   - Omit SES_FROM / API_KEY / CERT_ARN / DOMAIN_NAME on redeploy to keep existing values.
#   - Pass an explicit empty string (e.g. SES_FROM="") to clear a parameter (e.g. switch back to SMTP).

REGION="${AWS_REGION:-eu-west-2}"
STACK_NAME="${STACK_NAME:-greentree-prod}"
PROJECT_NAME="${PROJECT_NAME:-greentree}"
IMAGE_TAG="${IMAGE_TAG:-$(git rev-parse --short HEAD 2>/dev/null || date +%s)}"

ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
ECR_URI="${ACCOUNT_ID}.dkr.ecr.${REGION}.amazonaws.com/${PROJECT_NAME}"

echo "==> 1/5 Ensuring ECR repository '${PROJECT_NAME}' exists in ${REGION}..."
if ! aws ecr describe-repositories --repository-names "${PROJECT_NAME}" --region "${REGION}" >/dev/null 2>&1; then
  aws ecr create-repository \
    --repository-name "${PROJECT_NAME}" \
    --region "${REGION}" \
    --image-scanning-configuration scanOnPush=true >/dev/null
  aws ecr put-lifecycle-policy \
    --repository-name "${PROJECT_NAME}" \
    --region "${REGION}" \
    --lifecycle-policy-text '{"rules":[{"rulePriority":1,"description":"Keep last 10 images","selection":{"tagStatus":"any","countType":"imageCountMoreThan","countNumber":10},"action":{"type":"expire"}}]}' >/dev/null
fi

echo "==> 2/5 Building & pushing linux/amd64 Docker image ${ECR_URI}:${IMAGE_TAG}..."
aws ecr get-login-password --region "${REGION}" | docker login --username AWS --password-stdin "${ACCOUNT_ID}.dkr.ecr.${REGION}.amazonaws.com"
docker build --platform linux/amd64 -t "${ECR_URI}:${IMAGE_TAG}" -t "${ECR_URI}:latest" .
docker push "${ECR_URI}:${IMAGE_TAG}"
docker push "${ECR_URI}:latest"

echo "==> 3/5 Deploying CloudFormation stack '${STACK_NAME}'..."
PARAM_OVERRIDES=(
  "ProjectName=${PROJECT_NAME}"
  "ImageTag=${IMAGE_TAG}"
)
# Only override optional parameters when set; API_KEY requires a non-empty value to prevent accidental auth removal
if [[ -n "${SES_FROM+x}" ]]; then
  PARAM_OVERRIDES+=("SesFromAddress=${SES_FROM}")
fi
if [[ -n "${API_KEY:-}" ]]; then
  PARAM_OVERRIDES+=("ApiKey=${API_KEY}")
fi
if [[ -n "${CERT_ARN+x}" ]]; then
  PARAM_OVERRIDES+=("CertificateArn=${CERT_ARN}")
fi
if [[ -n "${DOMAIN_NAME+x}" ]]; then
  PARAM_OVERRIDES+=("DomainName=${DOMAIN_NAME}")
fi

aws cloudformation deploy \
  --region "${REGION}" \
  --stack-name "${STACK_NAME}" \
  --template-file aws/cloudformation.yaml \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides "${PARAM_OVERRIDES[@]}"

# Force a new ECS task rollout when API_KEY was rotated so running tasks reload the secret
if [[ -n "${API_KEY:-}" ]]; then
  echo "==> 4/5 Forcing ECS service rollout to load updated API_KEY secret..."
  aws ecs update-service \
    --region "${REGION}" \
    --cluster "${PROJECT_NAME}-cluster" \
    --service "${PROJECT_NAME}-service" \
    --force-new-deployment >/dev/null
else
  echo "==> 4/5 Skipping forced rollout (API_KEY unchanged)."
fi

echo "==> 5/5 Deployment complete! Stack outputs:"
aws cloudformation describe-stacks \
  --region "${REGION}" \
  --stack-name "${STACK_NAME}" \
  --query "Stacks[0].Outputs[*].[OutputKey,OutputValue]" \
  --output table
