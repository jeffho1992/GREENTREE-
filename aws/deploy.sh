#!/usr/bin/env bash
set -euo pipefail

# GreenTree AWS One-Command Deploy (ECS Fargate + S3 + EFS + SES + ALB)
# Prerequisites: aws CLI v2 configured, Docker running.
# Usage:
#   AWS_REGION=eu-west-2 SES_FROM="GreenTree <noreply@yourdomain.co.uk>" API_KEY="your-secret" ./aws/deploy.sh

REGION="${AWS_REGION:-eu-west-2}"
STACK_NAME="${STACK_NAME:-greentree-prod}"
PROJECT_NAME="${PROJECT_NAME:-greentree}"
IMAGE_TAG="${IMAGE_TAG:-$(git rev-parse --short HEAD 2>/dev/null || date +%s)}"
SES_FROM="${SES_FROM:-}"
API_KEY="${API_KEY:-}"

ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
ECR_URI="${ACCOUNT_ID}.dkr.ecr.${REGION}.amazonaws.com/${PROJECT_NAME}"

echo "==> 1/4 Ensuring ECR repository '${PROJECT_NAME}' exists in ${REGION}..."
aws ecr describe-repositories --repository-names "${PROJECT_NAME}" --region "${REGION}" >/dev/null 2>&1 || \
  aws ecr create-repository --repository-name "${PROJECT_NAME}" --region "${REGION}" >/dev/null

echo "==> 2/4 Building & pushing Docker image ${ECR_URI}:${IMAGE_TAG}..."
aws ecr get-login-password --region "${REGION}" | docker login --username AWS --password-stdin "${ACCOUNT_ID}.dkr.ecr.${REGION}.amazonaws.com"
docker build -t "${ECR_URI}:${IMAGE_TAG}" -t "${ECR_URI}:latest" .
docker push "${ECR_URI}:${IMAGE_TAG}"
docker push "${ECR_URI}:latest"

echo "==> 3/4 Deploying CloudFormation stack '${STACK_NAME}'..."
aws cloudformation deploy \
  --region "${REGION}" \
  --stack-name "${STACK_NAME}" \
  --template-file aws/cloudformation.yaml \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides \
    ProjectName="${PROJECT_NAME}" \
    ImageTag="${IMAGE_TAG}" \
    SesFromAddress="${SES_FROM}" \
    ApiKey="${API_KEY}"

echo "==> 4/4 Deployment complete! Stack outputs:"
aws cloudformation describe-stacks \
  --region "${REGION}" \
  --stack-name "${STACK_NAME}" \
  --query "Stacks[0].Outputs[*].[OutputKey,OutputValue]" \
  --output table
