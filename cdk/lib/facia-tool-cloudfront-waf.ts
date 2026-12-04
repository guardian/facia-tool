import type { GuStackProps } from '@guardian/cdk/lib/constructs/core';
import { GuStack } from '@guardian/cdk/lib/constructs/core';
import type { App } from 'aws-cdk-lib';
import { ArnFormat, CfnOutput, RemovalPolicy } from 'aws-cdk-lib';
import { LogGroup, RetentionDays } from 'aws-cdk-lib/aws-logs';
import { CfnLoggingConfiguration, CfnWebACL } from 'aws-cdk-lib/aws-wafv2';

const managedRule = (
	name: string,
	priority: number,
	overrideAction: CfnWebACL.OverrideActionProperty,
	excludedRules: string[] = [],
	options: {
		ruleName?: string;
		scopeDownStatement?: CfnWebACL.StatementProperty;
	} = {},
): CfnWebACL.RuleProperty => ({
	name: options.ruleName ?? `AWS-${name}`,
	priority,
	overrideAction,
	statement: {
		managedRuleGroupStatement: {
			name,
			vendorName: 'AWS',
			scopeDownStatement: options.scopeDownStatement,
			excludedRules: excludedRules.map((excludedName) => ({
				name: excludedName,
			})),
		},
	},
	visibilityConfig: {
		cloudWatchMetricsEnabled: true,
		metricName: options.ruleName ?? `AWS-${name}`,
		sampledRequestsEnabled: false,
	},
});

const labelHeaderRule = (
	name: string,
	priority: number,
	header: string,
	labelKey: string,
	scope: 'LABEL' | 'NAMESPACE' = 'NAMESPACE',
): CfnWebACL.RuleProperty => ({
	name,
	priority,
	action: {
		count: {
			customRequestHandling: {
				insertHeaders: [{ name: header, value: 'true' }],
			},
		},
	},
	statement: {
		labelMatchStatement: { key: labelKey, scope },
	},
	visibilityConfig: {
		cloudWatchMetricsEnabled: false,
		metricName: name,
		sampledRequestsEnabled: false,
	},
});

const commonRuleSetHeader: CfnWebACL.RuleProperty = {
	name: 'AWS-AWSManagedRulesCommonRuleSet-Header',
	priority: 11,
	action: {
		count: {
			customRequestHandling: {
				insertHeaders: [{ name: 'common-rule-set', value: 'true' }],
			},
		},
	},
	statement: {
		andStatement: {
			statements: [
				{
					labelMatchStatement: {
						key: 'awswaf:managed:aws:core-rule-set:',
						scope: 'NAMESPACE',
					},
				},
				...[
					'SizeRestrictions_Body',
					'SizeRestrictions_QueryString',
					'CrossSiteScripting_Body',
				].map((label) => ({
					notStatement: {
						statement: {
							labelMatchStatement: {
								key: `awswaf:managed:aws:core-rule-set:${label}`,
								scope: 'LABEL' as const,
							},
						},
					},
				})),
			],
		},
	},
	visibilityConfig: {
		cloudWatchMetricsEnabled: false,
		metricName: 'AWS-AWSManagedRulesCommonRuleSet-Header',
		sampledRequestsEnabled: false,
	},
};

const editorialXssEndpoints: CfnWebACL.StatementProperty = {
	orStatement: {
		statements: [
			['POST', '/v2Edits'],
			['PUT', '/userdata/clipboard'],
		].map(([method, path]) => ({
			andStatement: {
				statements: [
					{
						byteMatchStatement: {
							fieldToMatch: { method: {} },
							positionalConstraint: 'EXACTLY',
							searchString: method,
							textTransformations: [{ priority: 0, type: 'NONE' }],
						},
					},
					{
						byteMatchStatement: {
							fieldToMatch: { uriPath: {} },
							positionalConstraint: 'EXACTLY',
							searchString: path,
							textTransformations: [{ priority: 0, type: 'NONE' }],
						},
					},
				],
			},
		})),
	},
};

export class FaciaToolCloudFrontWaf extends GuStack {
	readonly webAclArn: string;

	constructor(scope: App, id: string, props: GuStackProps) {
		super(scope, id, {
			description: 'Facia Tool CloudFront WAF',
			...props,
		});

		const webAcl = new CfnWebACL(this, 'FaciaWAF', {
			name: `Facia-${this.stage}-WAF`,
			scope: 'CLOUDFRONT',
			defaultAction: { allow: {} },
			visibilityConfig: {
				cloudWatchMetricsEnabled: true,
				metricName: `Facia-${this.stage}-WAF`,
				sampledRequestsEnabled: false,
			},
			dataProtectionConfig: {
				dataProtections: [
					{
						action: 'SUBSTITUTION',
						field: {
							fieldType: 'SINGLE_HEADER',
							fieldKeys: ['authorization', 'cookie'],
						},
					},
					{
						action: 'SUBSTITUTION',
						field: { fieldType: 'QUERY_STRING' },
					},
				],
			},
			rules: [
				managedRule('AWSManagedRulesAdminProtectionRuleSet', 1, {
					none: {},
				}),
				managedRule('AWSManagedRulesAmazonIpReputationList', 2, {
					none: {},
				}),
				managedRule('AWSManagedRulesAnonymousIpList', 3, { count: {} }),
				managedRule('AWSManagedRulesCommonRuleSet', 4, { count: {} }, [
					// Keep the AWS 8 KiB rule in COUNT permanently; collection saves exceed it.
					'SizeRestrictions_BODY',
					'SizeRestrictions_QUERYSTRING',
					// Keep in COUNT even when enabling CommonRuleSet blocking: this
					// rule counts all paths, including editorial iframe false positives.
					// ManagedBodyXssOtherPaths enforces its label only on other requests.
					'CrossSiteScripting_BODY',
				]),
				managedRule('AWSManagedRulesKnownBadInputsRuleSet', 5, {
					none: {},
				}),
				managedRule('AWSManagedRulesLinuxRuleSet', 6, { count: {} }),
				managedRule('AWSManagedRulesUnixRuleSet', 7, { none: {} }, [], {
					scopeDownStatement: {
						notStatement: { statement: editorialXssEndpoints },
					},
				}),
				labelHeaderRule(
					'AWS-AWSManagedRulesAdminProtectionRuleSet-Header',
					8,
					'admin-protection-rule-set',
					'awswaf:managed:aws:admin-protection:',
				),
				labelHeaderRule(
					'AWS-AWSManagedRulesAmazonIpReputationList-Header',
					9,
					'amazon-ip-reputation-list',
					'awswaf:managed:aws:amazon-ip-list:',
				),
				labelHeaderRule(
					'AWS-AWSManagedRulesAnonymousIpList-Header',
					10,
					'anonymous-ip-list',
					'awswaf:managed:aws:anonymous-ip-list:',
				),
				commonRuleSetHeader,
				labelHeaderRule(
					'AWS-AWSManagedRulesKnownBadInputsRuleSet-Header',
					12,
					'known-bad-inputs-rule-set',
					'awswaf:managed:aws:known-bad-inputs:',
				),
				labelHeaderRule(
					'AWS-AWSManagedRulesLinuxRuleSet-Header',
					13,
					'linux-rule-set',
					'awswaf:managed:aws:linux-os:',
				),
				{
					name: 'BodyXssWithoutIframe',
					priority: 15,
					action: { count: {} },
					statement: {
						andStatement: {
							statements: [
								editorialXssEndpoints,
								{
									xssMatchStatement: {
										fieldToMatch: { body: { oversizeHandling: 'CONTINUE' } },
										textTransformations: [{ priority: 0, type: 'NONE' }],
									},
								},
								{
									notStatement: {
										statement: {
											byteMatchStatement: {
												fieldToMatch: {
													body: { oversizeHandling: 'CONTINUE' },
												},
												positionalConstraint: 'CONTAINS',
												searchString: '<iframe',
												textTransformations: [
													{ priority: 0, type: 'LOWERCASE' },
												],
											},
										},
									},
								},
							],
						},
					},
					visibilityConfig: {
						cloudWatchMetricsEnabled: true,
						metricName: 'BodyXssWithoutIframe',
						sampledRequestsEnabled: false,
					},
				},
				{
					name: 'ManagedBodyXssOtherPaths',
					priority: 16,
					action: { block: {} },
					statement: {
						andStatement: {
							statements: [
								{
									labelMatchStatement: {
										scope: 'LABEL',
										key: 'awswaf:managed:aws:core-rule-set:CrossSiteScripting_Body',
									},
								},
								{ notStatement: { statement: editorialXssEndpoints } },
							],
						},
					},
					visibilityConfig: {
						cloudWatchMetricsEnabled: true,
						metricName: 'ManagedBodyXssOtherPaths',
						sampledRequestsEnabled: false,
					},
				},
				managedRule('AWSManagedRulesUnixRuleSet', 17, { count: {} }, [], {
					ruleName: 'AWS-AWSManagedRulesUnixRuleSet-Editorial',
					scopeDownStatement: editorialXssEndpoints,
				}),
				labelHeaderRule(
					'AWS-AWSManagedRulesUnixRuleSet-Header',
					18,
					'unix-rule-set',
					'awswaf:managed:aws:posix-os:',
				),
			],
		});

		const logGroup = new LogGroup(this, 'WafLogGroup', {
			logGroupName: `aws-waf-logs-facia-tool-cloudfront-${this.stage.toLowerCase()}`,
			retention: RetentionDays.ONE_MONTH,
			removalPolicy: RemovalPolicy.RETAIN,
		});
		new CfnLoggingConfiguration(this, 'WafLogging', {
			resourceArn: webAcl.attrArn,
			logDestinationConfigs: [
				this.formatArn({
					service: 'logs',
					resource: 'log-group',
					resourceName: logGroup.logGroupName,
					arnFormat: ArnFormat.COLON_RESOURCE_NAME,
				}),
			],
			loggingFilter: {
				DefaultBehavior: 'DROP',
				Filters: [
					{
						Behavior: 'KEEP',
						Requirement: 'MEETS_ANY',
						Conditions: ['COUNT', 'BLOCK', 'EXCLUDED_AS_COUNT'].map(
							(Action) => ({ ActionCondition: { Action } }),
						),
					},
				],
			},
		});

		this.webAclArn = webAcl.attrArn;
		new CfnOutput(this, 'WebAclArn', {
			description: 'ARN of the CloudFront WebACL for association with Facia',
			value: webAcl.attrArn,
		});
	}
}
