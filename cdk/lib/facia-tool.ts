import { GuardianAwsAccounts } from '@guardian/aws-account-setup';
import { GuEc2App } from '@guardian/cdk';
import { AccessScope } from '@guardian/cdk/lib/constants';
import type { GuStackProps } from '@guardian/cdk/lib/constructs/core';
import {
	GuDistributionBucketParameter,
	GuStack,
} from '@guardian/cdk/lib/constructs/core';
import { GuCname } from '@guardian/cdk/lib/constructs/dns';
import { GuSecurityGroup, GuVpc, SubnetType } from '@guardian/cdk/lib/constructs/ec2';
import { GuAllowPolicy, GuPolicy } from '@guardian/cdk/lib/constructs/iam';
import type { App, CfnParameterProps } from 'aws-cdk-lib';
import { Aws, CfnOutput, CfnParameter, Duration, RemovalPolicy, Tags } from 'aws-cdk-lib';
import { Certificate } from 'aws-cdk-lib/aws-certificatemanager';
import {
	AllowedMethods,
	CachedMethods,
	CachePolicy,
	Distribution,
	HttpVersion,
	OriginProtocolPolicy,
	OriginRequestPolicy,
	PriceClass,
	SecurityPolicyProtocol,
	SSLMethod,
	ViewerProtocolPolicy,
} from 'aws-cdk-lib/aws-cloudfront';
import { HttpOrigin } from 'aws-cdk-lib/aws-cloudfront-origins';
import { AttributeType, Table } from 'aws-cdk-lib/aws-dynamodb';
import {
	InstanceType,
	Peer,
	Port,
	SecurityGroup,
	UserData,
} from 'aws-cdk-lib/aws-ec2';
import { ListenerAction, ListenerCondition } from 'aws-cdk-lib/aws-elasticloadbalancingv2';
// Second PR: uncomment together with the listener default action below.
// import type { CfnListener } from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import {
	AccountPrincipal,
	CompositePrincipal,
	Effect,
	ManagedPolicy,
	Policy,
	PolicyStatement,
	Role,
} from 'aws-cdk-lib/aws-iam';
import { Secret } from 'aws-cdk-lib/aws-secretsmanager';
import { CfnTopicPolicy, Topic } from 'aws-cdk-lib/aws-sns';

const app = 'facia-tool';
const applicationPort = 9000;
const originHeaderName = 'X-Gu-Facia-Origin-Verify';

/** Owned by the frontend account; granted to us by its own trust policy, so the name is fixed. */
const frontendRoleArn = `arn:aws:iam::${GuardianAwsAccounts.Frontend}:role/CmsFrontsRole-FaciaToolRole-1U44IWRZDIWAX`;

const allow = (actions: string[], resources: string[]) =>
	new PolicyStatement({ effect: Effect.ALLOW, actions, resources });

/** The resources an access grant has to be told about, because they are not fixed by stage alone. */
interface SharedAccessTargets {
	lowerCaseStage: string;
	frontPressedTable: string;
	userDataTableName: string;
	frontsUpdateTopicArn: string;
	feastPublicationTopicArn: string;
	capiPreviewRole: string;
	switchboardBucket: string;
}

export interface FaciaToolProps extends GuStackProps {
	/** Must match the `Host` header CloudFront forwards to the origin. */
	domainName: string;
	/**
	 * The pan-domain the tool authenticates against — `domainName` without the `fronts.` prefix.
	 * Must match `pandomain.domain` in the application secrets, because it names the settings
	 * object the instance is allowed to read.
	 */
	authDomain: string;
	/** The front-pressed lambda's DynamoDB table, owned by another stack. */
	frontPressedTable: string;
	/** The database's security group, from the `FaciaEditions` stack. */
	databaseSecurityGroupId: string;
	/** AWS-managed CloudFront origin-facing IPv4 prefix list in the ALB's region. */
	cloudFrontOriginPrefixListId: string;
	instanceType: string;
	minimumInstances: number;
	maximumInstances: number;
}

export class FaciaTool extends GuStack {
	constructor(scope: App, id: string, props: FaciaToolProps) {
		super(scope, id, { description: 'Facia Tool Service', ...props });

		const parameters = this.templateParameters(props.domainName);
		const parameter = (name: string) => parameters(name).valueAsString;

		const vpc = GuVpc.fromIdParameter(this, 'Vpc');

		const { frontPressedTable } = props;
		const lowerCaseStage = this.stage.toLowerCase();

		const { frontsUpdateTopic, feastPublicationTopic, userDataTable } =
			this.sharedResources(parameter);

		const ec2App = new GuEc2App(this, {
			app,
			access: this.stage === 'CODE'
				? {
						scope: AccessScope.RESTRICTED,
						cidrRanges: [Peer.prefixList(props.cloudFrontOriginPrefixListId)],
					}
				: { scope: AccessScope.PUBLIC },
			applicationPort,
			instanceType: new InstanceType(props.instanceType),
			monitoringConfiguration: {
				snsTopicName: 'pagerduty-notification-topic',
				// PROD serves ~290k requests a day with a handful of 5xx, so 1% is a long way
				// above the noise floor.
				http5xxAlarm: {
					tolerated5xxPercentage: 1,
					numberOfMinutesAboveThresholdBeforeAlarm: 5,
				},
				unhealthyInstancesAlarm: true,
			},
			applicationLogging: { enabled: true },
			instanceMetricGranularity: '1Minute',
			imageRecipe: 'editorial-tools-jammy-java11',
			userData: this.buildUserData({
				frontendRoleToAssume: frontendRoleArn,
				frontPressedTable,
				userDataTable: userDataTable.tableName,
			}),
			certificateProps: { domainName: props.domainName },
			scaling: {
				minimumInstances: props.minimumInstances,
				maximumInstances: props.maximumInstances,
			},
			healthcheck: { path: '/_healthcheck' },
			additionalPolicies: this.applicationPolicies({
				frontendRoleToAssume: frontendRoleArn,
				frontPressedTable,
				lowerCaseStage,
				authDomain: props.authDomain,
				userDataTableName: userDataTable.tableName,
				frontsUpdateTopicArn: frontsUpdateTopic.topicArn,
				feastPublicationTopicArn: feastPublicationTopic.topicArn,
				capiPreviewRole: parameter('CapiPreviewRole'),
				switchboardBucket: parameter('SwitchboardBucket'),
			}),
			vpc,
			privateSubnets: GuVpc.subnetsFromParameter(this, {
				type: SubnetType.PRIVATE,
			}),
			publicSubnets: GuVpc.subnetsFromParameter(this, {
				type: SubnetType.PUBLIC,
			}),
		});

		const originSecret = new Secret(this, 'CloudFrontOriginSecret', {
			description: `CloudFront origin verification for facia-tool ${this.stage}`,
			generateSecretString: {
				passwordLength: 64,
				excludePunctuation: true,
			},
			removalPolicy: RemovalPolicy.RETAIN,
		});
		const originHeaderValue = originSecret.secretValue.unsafeUnwrap();

		// Install the matching rule before enforcing it, so the second deployment cannot
		// switch the default action before the forwarding rule exists.
		ec2App.listener.addAction('CloudFrontOrigin', {
			priority: 1,
			conditions: [ListenerCondition.httpHeader(originHeaderName, [originHeaderValue])],
			action: ListenerAction.forward([ec2App.targetGroup]),
		});

		// Second PR: uncomment only after this header has propagated to CloudFront in
		// the target stage and the matching listener rule has been verified. Update
		// the default-action assertion and snapshots in facia-tool.test.ts as well.
		// const listener = ec2App.listener.node.defaultChild as CfnListener;
		// listener.defaultActions = [{ type: 'fixed-response', fixedResponseConfig: { statusCode: '403', contentType: 'text/plain', messageBody: 'Access denied' } }];

		this.cloudFront({
			parameter,
			domainName: props.domainName,
			originDomainName: ec2App.loadBalancer.loadBalancerDnsName,
			originHeaderValue,
		});

		const databaseSecurityGroup = SecurityGroup.fromSecurityGroupId(
			this,
			'DatabaseSecurityGroup',
			props.databaseSecurityGroupId,
			{ mutable: true },
		);

		// A dedicated group, so the Postgres rule is never replayed onto the shared CAPI endpoint group.
		const databaseAccessSecurityGroup = new GuSecurityGroup(
			this,
			'DatabaseAccessSecurityGroup',
			{
				app,
				vpc,
				description:
					'Allows facia-tool instances to reach the fronts Postgres database',
				allowAllOutbound: false,
			},
		);
		databaseAccessSecurityGroup.connections.allowTo(
			databaseSecurityGroup,
			Port.tcp(5432),
			'Postgres',
		);

		const capiEndpointSecurityGroup = SecurityGroup.fromSecurityGroupId(
			this,
			'CapiEndpointSecurityGroup',
			parameter('CapiEndpointSsmKeyNewVPC'),
			{ mutable: false },
		);

		ec2App.autoScalingGroup.instanceLaunchTemplate.connections.addSecurityGroup(
			databaseAccessSecurityGroup,
			capiEndpointSecurityGroup,
		);

		if (this.stage === 'CODE') {
			this.developerPolicy({
				lowerCaseStage,
				frontPressedTable,
				userDataTableName: userDataTable.tableName,
				frontsUpdateTopicArn: frontsUpdateTopic.topicArn,
				feastPublicationTopicArn: feastPublicationTopic.topicArn,
				capiPreviewRole: parameter('CapiPreviewRole'),
				switchboardBucket: parameter('SwitchboardBucket'),
			});
		}
	}

	/**
	 * Scopes `kms:Decrypt` to decryption performed on our behalf by Parameter Store. The only
	 * thing we decrypt is the SecureString holding the database password, and it uses the
	 * AWS-managed `aws/ssm` key, which has no stable ARN to name in a `Resource` element.
	 */
	private get viaSsmOrSqs(): Record<string, Record<string, string[]>> {
		return {
			StringEquals: { 'kms:ViaService': [`ssm.${this.region}.amazonaws.com`, `sqs.${this.region}.amazonaws.com`] },
		};
	}

	/**
	 * Parameters inherited from the YAML template this stack replaced. Riff-Raff carries the
	 * previous value over for the ones without a default, so they keep the values they already have.
	 */
	private templateParameters(domainName: string): (name: string) => CfnParameter {
		const definitions: Array<
			Omit<CfnParameterProps, 'type'> & { name: string; type: string }
		> = [
			{
				name: 'SwitchboardBucket',
				type: 'String',
				description: 'Bucket where switchboard writes switches status',
				default: 'arn:aws:s3:::facia-switches/*',
			},
			{
				name: 'CloudFrontCertificateArn',
				type: 'AWS::SSM::Parameter::Value<String>',
				description:
					'The ARN of the certificate for the Cloudfront distribution. Must be created in us-east-1.',
				default: `/INFRA/${domainName}/cloudFrontCertificateArn`,
			},
			{
				name: 'CapiPreviewRole',
				type: 'String',
				description: 'ARN of the CAPI preview role',
			},
			{
				name: 'UserDataTablePrefix',
				type: 'String',
				default: 'fronts-user-data-table',
			},
			{
				name: 'CapiEndpointSsmKeyNewVPC',
				type: 'AWS::SSM::Parameter::Value<String>',
				description: 'SSM key containing security group of the CAPI endpoint',
				default: '/newvpc/endpoint/capi/PROD',
			},
		];

		if (this.stage === 'CODE') {
			definitions.push({
				name: 'CloudFrontWebAclArn',
				type: 'AWS::SSM::Parameter::Value<String>',
				description: 'SSM parameter containing the CloudFront WebACL ARN',
				default: '/CODE/cms-fronts/faciaWebAclArn',
			});
		}

		const parameters = new Map<string, CfnParameter>(
			definitions.map(({ name, ...props }) => {
				const parameter = new CfnParameter(this, name, props);
				parameter.overrideLogicalId(name);
				return [name, parameter];
			}),
		);

		return (name) => {
			const parameter = parameters.get(name);
			if (!parameter) {
				throw new Error(`No such template parameter: ${name}`);
			}
			return parameter;
		};
	}

	/**
	 * `FaciaCloudfront` is a pass-through, not a cache: the legacy `ForwardedValues` spelling of
	 * `headers: ['*']` tells CloudFront not to cache at all.
	 */
	private cloudFront({
		parameter,
		domainName,
		originDomainName,
		originHeaderValue,
	}: {
		parameter: (name: string) => string;
		domainName: string;
		originDomainName: string;
		originHeaderValue: string;
	}): void {
		const certificateArn = parameter('CloudFrontCertificateArn');

		const distribution = new Distribution(this, 'FaciaCloudfront', {
			webAclId:
				this.stage === 'CODE' ? parameter('CloudFrontWebAclArn') : undefined,
			domainNames: [domainName],
			certificate: Certificate.fromCertificateArn(
				this,
				'CloudFrontCertificate',
				certificateArn,
			),
			minimumProtocolVersion: SecurityPolicyProtocol.TLS_V1_2_2021,
			sslSupportMethod: SSLMethod.SNI,
			defaultRootObject: 'v2',
			httpVersion: HttpVersion.HTTP2,
			enableIpv6: true,
			priceClass: PriceClass.PRICE_CLASS_ALL,
			enabled: true,
			defaultBehavior: {
				origin: new HttpOrigin(originDomainName, {
					originId: app,
					protocolPolicy: OriginProtocolPolicy.HTTPS_ONLY,
					httpsPort: 443,
					customHeaders: { [originHeaderName]: originHeaderValue },
				}),
				allowedMethods: AllowedMethods.ALLOW_ALL,
				cachedMethods: CachedMethods.CACHE_GET_HEAD,
				compress: true,
				viewerProtocolPolicy: ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
				cachePolicy: CachePolicy.CACHING_DISABLED,
				// ALL_VIEWER, not ALL_VIEWER_EXCEPT_HOST_HEADER: the ALB certificate and
				// pan-domain auth both depend on the origin receiving the viewer's Host header.
				originRequestPolicy: OriginRequestPolicy.ALL_VIEWER,
			},
		});
		this.overrideLogicalId(distribution, {
			logicalId: 'FaciaCloudfront',
			reason: 'Distribution previously defined in the YAML template',
		});

		new GuCname(this, 'DnsRecord', {
			app,
			domainName,
			resourceRecord: `${distribution.distributionDomainName}.`,
			ttl: Duration.seconds(900),
		});
	}

	private bucketArn(bucketName: string, key?: string): string {
		return this.formatArn({
			service: 's3',
			region: '',
			account: '',
			resource: bucketName,
			resourceName: key,
		});
	}

	private dynamoTableArn(tableName: string): string {
		return this.formatArn({
			service: 'dynamodb',
			resource: 'table',
			resourceName: tableName,
		});
	}

	/** Resources that outlive the compute, so they keep the logical IDs they had in the YAML template. */
	private sharedResources(parameter: (name: string) => string): {
		frontsUpdateTopic: Topic;
		feastPublicationTopic: Topic;
		userDataTable: Table;
	} {
		const retained = (logicalId: string) => ({
			logicalId,
			reason: 'Stateful resource previously defined in the YAML template',
		});

		const frontsUpdateTopic = new Topic(this, 'FrontsUpdateSNSTopic', {
			displayName: 'SNS Topic for fronts updates (both draft & live)',
		});
		this.overrideLogicalId(frontsUpdateTopic, retained('FrontsUpdateSNSTopic'));

		const feastPublicationTopic = new Topic(this, 'FeastPublicationTopic');
		this.overrideLogicalId(
			feastPublicationTopic,
			retained('FeastPublicationTopic'),
		);

		const subscribers = {
			MobileAccount: GuardianAwsAccounts.Mobile,
			FrontendAccount: GuardianAwsAccounts.Frontend,
			OphanAccount: GuardianAwsAccounts.Ophan,
		};
		const frontsUpdateTopicPolicy = new CfnTopicPolicy(
			this,
			'FrontsUpdateSNSPolicy',
			{
				topics: [frontsUpdateTopic.topicArn],
				policyDocument: {
					Statement: Object.entries(subscribers).map(([sid, accountId]) => ({
						Sid: sid,
						Effect: 'Allow',
						Principal: { AWS: accountId },
						Action: 'sns:Subscribe',
						Resource: frontsUpdateTopic.topicArn,
					})),
				},
			},
		);
		// An L1 construct, so it has no defaultChild for GuStack.overrideLogicalId to reach.
		frontsUpdateTopicPolicy.overrideLogicalId('FrontsUpdateSNSPolicy');

		const storageConsumerRole = new Role(this, 'StorageConsumerRole', {
			path: '/',
			assumedBy: new CompositePrincipal(
				...[
					GuardianAwsAccounts.Frontend,
					GuardianAwsAccounts.Mobile,
					GuardianAwsAccounts.Ophan,
					GuardianAwsAccounts.CAPI,
				].map((accountId) => new AccountPrincipal(accountId)),
			),
		});
		this.overrideLogicalId(storageConsumerRole, retained('StorageConsumerRole'));

		const storageBucketPolicy = new Policy(this, 'StorageConsumerBucketPolicy', {
			policyName: 'StorageBucket',
			roles: [storageConsumerRole],
			statements: [
				new PolicyStatement({
					effect: Effect.ALLOW,
					actions: ['s3:GetObject', 's3:PutObject', 's3:PutObjectAcl'],
					resources: [this.bucketArn('facia-tool-store', `${this.stage}/*`)],
				}),
				new PolicyStatement({
					effect: Effect.ALLOW,
					actions: ['s3:ListBucket'],
					resources: [this.bucketArn('facia-tool-store')],
				}),
			],
		});
		this.overrideLogicalId(storageBucketPolicy, retained('StorageBucket'));

		const userDataTable = new Table(this, 'UserDataTable', {
			tableName: `${parameter('UserDataTablePrefix')}-${this.stage}`,
			partitionKey: { name: 'email', type: AttributeType.STRING },
			readCapacity: 5,
			writeCapacity: 5,
		});
		Tags.of(userDataTable).add('devx-backup-enabled', 'true');
		this.overrideLogicalId(
			userDataTable,
			retained('FrontsUserDataDynamoTable'),
		);

		const storageConsumerRoleOutput = new CfnOutput(
			this,
			'StorageConsumerRoleOutput',
			{
				description:
					'Role to be assumed for cross account access to the bucket',
				value: storageConsumerRole.roleName,
			},
		);
		storageConsumerRoleOutput.overrideLogicalId('StorageConsumerRole');

		// cms-fronts-<stage>-eventbridge-to-fanout imports this export, so its name and value must not change.
		const frontsUpdateTopicOutput = new CfnOutput(
			this,
			'FrontsUpdateSNSTopicARNOutput',
			{
				description: 'ARN of the SNS topic',
				value: frontsUpdateTopic.topicArn,
				exportName: `${Aws.STACK_NAME}-FrontsUpdateSNSTopicARN`,
			},
		);
		frontsUpdateTopicOutput.overrideLogicalId('FrontsUpdateSNSTopicARN');

		const feastPublicationTopicOutput = new CfnOutput(
			this,
			'FeastPublicationSNSTopicOutput',
			{
				description: 'ARN of the SNS topic',
				value: feastPublicationTopic.topicArn,
				exportName: `${Aws.STACK_NAME}-FeastPublicationSNSTopicARN`,
			},
		);
		feastPublicationTopicOutput.overrideLogicalId('FeastPublicationSNSTopic');

		return { frontsUpdateTopic, feastPublicationTopic, userDataTable };
	}

	/** CODE-only: lets a developer run facia-tool on their own machine against CODE resources. */
	private developerPolicy(targets: SharedAccessTargets): void {
		const policy = new ManagedPolicy(this, 'RunFaciaToolLocally', {
			description: 'Policy used for running fronts-tool locally',
			path: `/developer-policy/guardian/facia-tool/cms-fronts/${this.stage}/run-fronts-tool-locally/`,
			statements: [
				...Object.values(this.sharedAccess(targets)).flat(),

				// Developer-only below here: the instance gets these from GuInstanceRole, reads
				// different objects, or does not need them at all.

				// The instance gets this from `GuParameterStoreReadPolicy`; this policy is not
				// included in sharedAccess, so it needs its own grant.
				allow(
					['ssm:GetParameter'],
					[
						this.formatArn({
							service: 'ssm',
							resource: 'parameter',
							resourceName: `${this.stage}/${this.stack}/${app}/*`,
						}),
					],
				),
				allow(
					['s3:GetObject'],
					[
						this.bucketArn('facia-dist', `${this.stage}/*`),
						this.bucketArn(
							'facia-private',
							`${app}.application.secrets.local.conf`,
						),
						this.bucketArn('facia-private', `${app}.local.properties`),
					],
				),
				allow(
					[
						'ec2:DescribeTags',
						'ec2:DescribeInstances',
						'autoscaling:DescribeAutoScalingGroups',
						'autoscaling:DescribeAutoScalingInstances',
						'rds:DescribeDBInstances',
					],
					['*'],
				),
				allow(
					['s3:GetObject'],
					[
						this.bucketArn(
							'pan-domain-auth-settings',
							'local.dev-gutools.co.uk.settings',
						),
						this.bucketArn('pan-domain-auth-settings', '*.p12'),
					],
				),
			],
		});
		this.overrideLogicalId(policy, {
			logicalId: 'RunFaciaToolLocally',
			reason: 'Developer policy previously defined in the YAML template',
		});
	}

	private buildUserData({
		frontendRoleToAssume,
		frontPressedTable,
		userDataTable,
	}: {
		frontendRoleToAssume: string;
		frontPressedTable: string;
		userDataTable: string;
	}): UserData {
		const distributionBucket =
			GuDistributionBucketParameter.getInstance(this).valueAsString;
		const userData = UserData.forLinux({ shebang: '#!/bin/bash -ev' });

		// Installing the .deb starts the service, so the user and its config must be in place first.
		userData.addCommands(
			`groupadd --force --system ${app}`,
			`useradd --system --gid ${app} --home-dir /home/${app} --create-home --shell /usr/sbin/nologin ${app} || true`,
			`mkdir -p /etc/gu`,
			`aws s3 cp s3://facia-private/${app}.application.secrets.${this.stage}.conf /etc/gu/${app}.application.secrets.conf --region ${this.region}`,
			`chown ${app} /etc/gu/${app}.application.secrets.conf`,
			`chmod 400 /etc/gu/${app}.application.secrets.conf`,
			`cat > /etc/gu/${app}.properties <<'EOF'
STAGE=${this.stage}
STS_ROLE=${frontendRoleToAssume}
FRONT_PRESSED_TABLE=${frontPressedTable}
USER_DATA_TABLE=${userDataTable}
EOF`,
			`aws s3 cp s3://${distributionBucket}/${this.stack}/${this.stage}/${app}/${app}_1.0_all.deb /home/${app}/${app}.all.deb --region ${this.region}`,
			`dpkg -i /home/${app}/${app}.all.deb`,
		);

		return userData;
	}

	/**
	 * Access that the instance and a developer running the tool locally both need, keyed by the
	 * instance-role policy resource that carries it. Those keys are the logical IDs of live
	 * `AWS::IAM::Policy` resources, so they must not change.
	 */
	private sharedAccess({
		lowerCaseStage,
		frontPressedTable,
		userDataTableName,
		frontsUpdateTopicArn,
		feastPublicationTopicArn,
		capiPreviewRole,
		switchboardBucket,
	}: SharedAccessTargets): Record<string, PolicyStatement[]> {
		return {
			// `ssm:GetParameter` is deliberately absent: `GuParameterStoreReadPolicy` already
			// grants the instance the convention path. Decryption is not covered by it.
			ParameterStorePolicy: [
				new PolicyStatement({
					effect: Effect.ALLOW,
					actions: ['kms:Decrypt'],
					resources: ['*'],
					conditions: this.viaSsmOrSqs,
				}),
			],

			PublishEventsQueuePolicy: [
				allow(
					['sqs:ReceiveMessage', 'sqs:DeleteMessage'],
					[
						this.formatArn({
							service: 'sqs',
							resource: `publish-events-${this.stage}`,
						}),
					],
				),
			],

			UserDataTablePolicy: [
				allow(
					[
						'dynamodb:GetItem',
						'dynamodb:Query',
						'dynamodb:PutItem',
						'dynamodb:UpdateItem',
						'dynamodb:Scan',
					],
					[this.dynamoTableArn(userDataTableName)],
				),
			],

			PressedFrontsStatusPolicy: [
				allow(
					['dynamodb:GetItem', 'dynamodb:Query'],
					[this.dynamoTableArn(frontPressedTable)],
				),
			],

			EditionsBucketsPolicy: [
				allow(
					['s3:PutObject'],
					[
						this.bucketArn(`published-editions-${lowerCaseStage}`, '*'),
						this.bucketArn(`preview-editions-${lowerCaseStage}`, '*'),
					],
				),
			],

			PublishTopicPolicy: [
				allow(['sns:Publish'], [frontsUpdateTopicArn, feastPublicationTopicArn]),
			],

			StorageBucketPolicy: [
				allow(
					['s3:GetObject', 's3:PutObject', 's3:PutObjectAcl'],
					[this.bucketArn('facia-tool-store', `${this.stage}/*`)],
				),
				allow(['s3:ListBucket'], [this.bucketArn('facia-tool-store')]),
			],

			SwitchesPolicy: [allow(['s3:GetObject'], [switchboardBucket])],

			PermissionsPolicy: [
				allow(
					['s3:GetObject'],
					[this.bucketArn('permissions-cache', `${this.stage}/*`)],
				),
			],

			AssumeCapiPreviewRolePolicy: [
				allow(['sts:AssumeRole'], [capiPreviewRole]),
			],
		};
	}

	private applicationPolicies(
		targets: SharedAccessTargets & {
			frontendRoleToAssume: string;
			authDomain: string;
		},
	): GuPolicy[] {
		return [
			...Object.entries(this.sharedAccess(targets)).map(
				([id, statements]) => new GuPolicy(this, id, { statements }),
			),

			// The one object user data copies at boot. The bucket also holds other applications'
			// secrets, which facia-tool has no business reading.
			new GuAllowPolicy(this, 'PrivateConfigPolicy', {
				actions: ['s3:GetObject'],
				resources: [
					this.bucketArn(
						'facia-private',
						`${app}.application.secrets.${this.stage}.conf`,
					),
				],
			}),

			new GuAllowPolicy(this, 'SendEmailPolicy', {
				actions: ['ses:SendEmail'],
				resources: ['*'],
			}),

			// The one Describe permission GuDescribeEC2Policy does not already grant.
			new GuAllowPolicy(this, 'DescribeDatabasesPolicy', {
				actions: ['rds:DescribeDBInstances'],
				resources: ['*'],
			}),

			// `<domain>.settings` is what PanDomainAuthSettingsRefresher loads; the `.p12` is the
			// Google service account key named by that file, which Google2FAGroupChecker reads from
			// the same bucket on every login. The key's name is only known at runtime, hence `*.p12`.
			new GuAllowPolicy(this, 'PanDomainPolicy', {
				actions: ['s3:GetObject'],
				resources: [
					this.bucketArn(
						'pan-domain-auth-settings',
						`${targets.authDomain}.settings`,
					),
					this.bucketArn('pan-domain-auth-settings', '*.p12'),
				],
			}),

			new GuAllowPolicy(this, 'CloudwatchPolicy', {
				actions: [
					'cloudwatch:GetMetricStatistics',
					'cloudwatch:ListMetrics',
					'cloudwatch:PutMetricData',
				],
				resources: ['*'],
			}),

			new GuAllowPolicy(this, 'AssumeFrontendRolePolicy', {
				actions: ['sts:AssumeRole'],
				resources: [targets.frontendRoleToAssume],
			}),
		];
	}
}
