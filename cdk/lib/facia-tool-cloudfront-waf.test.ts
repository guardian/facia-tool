import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { FaciaToolCloudFrontWaf } from './facia-tool-cloudfront-waf';

const editorialEndpoints = {
	OrStatement: {
		Statements: [
			['POST', '/v2Edits'],
			['PUT', '/userdata/clipboard'],
		].map(([method, path]) => ({
			AndStatement: {
				Statements: [
					{
						ByteMatchStatement: {
							FieldToMatch: { Method: {} },
							PositionalConstraint: 'EXACTLY',
							SearchString: method,
							TextTransformations: [{ Priority: 0, Type: 'NONE' }],
						},
					},
					{
						ByteMatchStatement: {
							FieldToMatch: { UriPath: {} },
							PositionalConstraint: 'EXACTLY',
							SearchString: path,
							TextTransformations: [{ Priority: 0, Type: 'NONE' }],
						},
					},
				],
			},
		})),
	},
};

describe('The FaciaToolCloudFrontWaf stack', () => {
	const managedRuleSetsToBlock = [
		'AWS-AWSManagedRulesLinuxRuleSet',
		'AWS-AWSManagedRulesAdminProtectionRuleSet',
		'AWS-AWSManagedRulesAmazonIpReputationList',
		'AWS-AWSManagedRulesKnownBadInputsRuleSet',
		'AWS-AWSManagedRulesUnixRuleSet',
	];

	it.each(['CODE', 'PROD'])(
		'enables selected managed rule sets in the %s CloudFront WAF and reports its ARN',
		(stage) => {
			const app = new App();
			const stack = new FaciaToolCloudFrontWaf(
				app,
				`FaciaToolCloudFrontWaf-useast-1-${stage}`,
				{
					stack: 'cms-fronts',
					stage,
					env: { region: 'us-east-1' },
				},
			);
			const template = Template.fromStack(stack);
			const rules = [
				'AWS-AWSManagedRulesAdminProtectionRuleSet',
				'AWS-AWSManagedRulesAmazonIpReputationList',
				'AWS-AWSManagedRulesAnonymousIpList',
				'AWS-AWSManagedRulesCommonRuleSet',
				'AWS-AWSManagedRulesKnownBadInputsRuleSet',
				'AWS-AWSManagedRulesLinuxRuleSet',
				'AWS-AWSManagedRulesUnixRuleSet',
				'AWS-AWSManagedRulesAnonymousIpList-Header',
				'AWS-AWSManagedRulesCommonRuleSet-Header',
				'BodyXssWithoutIframe',
				'ManagedBodyXssOtherPaths',
				'AWS-AWSManagedRulesUnixRuleSet-Editorial',
				'AWS-AWSManagedRulesUnixRuleSet-Header',
			] as const;
			const priorities = [1, 2, 3, 4, 5, 6, 7, 10, 11, 15, 16, 17, 18];

			template.hasResourceProperties('AWS::WAFv2::WebACL', {
				Name: `Facia-${stage}-WAF`,
				Scope: 'CLOUDFRONT',
				DefaultAction: { Allow: {} },
				Rules: Match.arrayEquals(
					rules.map((name, index) =>
						Match.objectLike({
							Name: name,
							Priority: priorities[index],
							...(index < 7 ||
							name === 'AWS-AWSManagedRulesUnixRuleSet-Editorial'
								? {
										OverrideAction: managedRuleSetsToBlock.includes(name)
											? { None: {} }
											: { Count: {} },
									}
								: name === 'ManagedBodyXssOtherPaths'
									? { Action: { Block: {} } }
									: { Action: { Count: Match.anyValue() } }),
						}),
					),
				),
			});
			template.hasResourceProperties('AWS::Logs::LogGroup', {
				LogGroupName: `aws-waf-logs-facia-tool-cloudfront-${stage.toLowerCase()}`,
			});
			template.hasResourceProperties('AWS::WAFv2::WebACL', {
				Rules: Match.arrayWith([
					Match.objectLike({
						Name: 'AWS-AWSManagedRulesCommonRuleSet',
						OverrideAction: { Count: {} },
						Statement: {
							ManagedRuleGroupStatement: {
								ExcludedRules: [
									{ Name: 'SizeRestrictions_BODY' },
									{ Name: 'SizeRestrictions_QUERYSTRING' },
									{ Name: 'CrossSiteScripting_BODY' },
								],
							},
						},
					}),
				]),
			});
			template.hasResourceProperties('AWS::WAFv2::WebACL', {
				Rules: Match.arrayWith([
					Match.objectLike({
						Name: 'AWS-AWSManagedRulesUnixRuleSet',
						OverrideAction: { None: {} },
						Statement: {
							ManagedRuleGroupStatement: Match.objectLike({
								Name: 'AWSManagedRulesUnixRuleSet',
								VendorName: 'AWS',
								ScopeDownStatement: {
									NotStatement: { Statement: editorialEndpoints },
								},
							}),
						},
					}),
					Match.objectLike({
						Name: 'AWS-AWSManagedRulesUnixRuleSet-Editorial',
						OverrideAction: { Count: {} },
						Statement: {
							ManagedRuleGroupStatement: Match.objectLike({
								Name: 'AWSManagedRulesUnixRuleSet',
								VendorName: 'AWS',
								ScopeDownStatement: editorialEndpoints,
							}),
						},
					}),
				]),
			});
			template.hasOutput('WebAclArn', {});
			template.hasResourceProperties('AWS::WAFv2::WebACL', {
				Rules: Match.arrayWith([
					Match.objectLike({
						Name: 'AWS-AWSManagedRulesAnonymousIpList-Header',
						Action: {
							Count: {
								CustomRequestHandling: {
									InsertHeaders: [{ Name: 'anonymous-ip-list', Value: 'true' }],
								},
							},
						},
						Statement: {
							LabelMatchStatement: {
								Key: 'awswaf:managed:aws:anonymous-ip-list:',
								Scope: 'NAMESPACE',
							},
						},
					}),
					Match.objectLike({
						Name: 'AWS-AWSManagedRulesCommonRuleSet-Header',
						Action: {
							Count: {
								CustomRequestHandling: {
									InsertHeaders: [{ Name: 'common-rule-set', Value: 'true' }],
								},
							},
						},
					}),
					Match.objectLike({
						Name: 'AWS-AWSManagedRulesUnixRuleSet-Header',
						Action: {
							Count: {
								CustomRequestHandling: {
									InsertHeaders: [{ Name: 'unix-rule-set', Value: 'true' }],
								},
							},
						},
					}),
				]),
			});
		},
	);

	it('counts body XSS only when the inspected body has no literal iframe prefix', () => {
		const app = new App();
		const stack = new FaciaToolCloudFrontWaf(app, 'Waf', {
			stack: 'cms-fronts',
			stage: 'CODE',
			env: { region: 'us-east-1' },
		});
		const template = Template.fromStack(stack);
		template.hasResourceProperties('AWS::WAFv2::WebACL', {
			Rules: Match.arrayWith([
				{
					Name: 'BodyXssWithoutIframe',
					Priority: 15,
					Action: { Count: {} },
					Statement: {
						AndStatement: {
							Statements: [
								editorialEndpoints,
								{
									XssMatchStatement: {
										FieldToMatch: { Body: { OversizeHandling: 'CONTINUE' } },
										TextTransformations: [{ Priority: 0, Type: 'NONE' }],
									},
								},
								{
									NotStatement: {
										Statement: {
											ByteMatchStatement: {
												FieldToMatch: {
													Body: { OversizeHandling: 'CONTINUE' },
												},
												PositionalConstraint: 'CONTAINS',
												SearchString: '<iframe',
												TextTransformations: [
													{ Priority: 0, Type: 'LOWERCASE' },
												],
											},
										},
									},
								},
							],
						},
					},
					VisibilityConfig: {
						CloudWatchMetricsEnabled: true,
						MetricName: 'BodyXssWithoutIframe',
						SampledRequestsEnabled: false,
					},
				},
				{
					Name: 'ManagedBodyXssOtherPaths',
					Priority: 16,
					Action: { Block: {} },
					Statement: {
						AndStatement: {
							Statements: [
								{
									LabelMatchStatement: {
										Scope: 'LABEL',
										Key: 'awswaf:managed:aws:core-rule-set:CrossSiteScripting_Body',
									},
								},
								{ NotStatement: { Statement: editorialEndpoints } },
							],
						},
					},
					VisibilityConfig: {
						CloudWatchMetricsEnabled: true,
						MetricName: 'ManagedBodyXssOtherPaths',
						SampledRequestsEnabled: false,
					},
				},
			]),
		});
	});

	it('logs count and block matches with sensitive fields protected', () => {
		const app = new App();
		const stack = new FaciaToolCloudFrontWaf(app, 'Waf', {
			stack: 'cms-fronts',
			stage: 'CODE',
			env: { region: 'us-east-1' },
		});
		const template = Template.fromStack(stack);
		const webAclId = template.getResourceId('AWS::WAFv2::WebACL');
		const logGroupId = template.getResourceId('AWS::Logs::LogGroup');

		template.hasResourceProperties('AWS::WAFv2::WebACL', {
			DataProtectionConfig: {
				DataProtections: [
					{
						Action: 'SUBSTITUTION',
						Field: {
							FieldType: 'SINGLE_HEADER',
							FieldKeys: ['authorization', 'cookie'],
						},
					},
					{
						Action: 'SUBSTITUTION',
						Field: { FieldType: 'QUERY_STRING' },
					},
				],
			},
		});
		template.hasResource('AWS::Logs::LogGroup', {
			Properties: {
				LogGroupName: 'aws-waf-logs-facia-tool-cloudfront-code',
				RetentionInDays: 30,
			},
			DeletionPolicy: 'Retain',
		});
		template.hasResourceProperties('AWS::WAFv2::LoggingConfiguration', {
			ResourceArn: { 'Fn::GetAtt': [webAclId, 'Arn'] },
			LogDestinationConfigs: [
				{
					'Fn::Join': [
						'',
						[
							'arn:',
							{ Ref: 'AWS::Partition' },
							':logs:us-east-1:',
							{ Ref: 'AWS::AccountId' },
							':log-group:',
							{ Ref: logGroupId },
						],
					],
				},
			],
			LoggingFilter: {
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
	});
});
