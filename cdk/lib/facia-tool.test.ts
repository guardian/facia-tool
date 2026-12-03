import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { FaciaEditions } from './facia-editions';
import { FaciaTool } from './facia-tool';

const expectCloudFrontOnlyAlbIngress = (template: Template) => {
	const albGroup = {
		'Fn::GetAtt': ['LoadBalancerFaciatoolSecurityGroupF59B8036', 'GroupId'],
	};
	const cloudFrontGroup = {
		'Fn::GetAtt': ['RestrictedIngressSecurityGroupFaciatool6A0BEAA0', 'GroupId'],
	};
	template.hasResourceProperties('AWS::ElasticLoadBalancingV2::LoadBalancer', {
		Scheme: 'internet-facing',
		SecurityGroups: [albGroup, cloudFrontGroup],
	});
	const groups = template.findResources('AWS::EC2::SecurityGroup');
	for (const logicalId of [
		'LoadBalancerFaciatoolSecurityGroupF59B8036',
		'RestrictedIngressSecurityGroupFaciatool6A0BEAA0',
	]) {
		const group: unknown = groups[logicalId];
		expect(group).toBeDefined();
		expect(group).not.toHaveProperty('Properties.SecurityGroupIngress');
	}
	expect(
		template.findResources('AWS::EC2::SecurityGroupIngress', {
			Properties: { GroupId: albGroup },
		}),
	).toEqual({});
	expect(
		template.findResources('AWS::EC2::SecurityGroupIngress', {
			Properties: { GroupId: cloudFrontGroup },
		}),
	).toEqual({
		RestrictedIngressSecurityGroupFaciatoolfrompl4fa045264435E8E0F11: {
			Type: 'AWS::EC2::SecurityGroupIngress',
			Properties: {
				Description: 'Allow access on port 443 from pl-4fa04526',
				FromPort: 443,
				GroupId: cloudFrontGroup,
				IpProtocol: 'tcp',
				SourcePrefixListId: 'pl-4fa04526',
				ToPort: 443,
			},
		},
	});
};

const expectOriginHeaderMatching = (template: Template) => {
	template.resourceCountIs('AWS::SecretsManager::Secret', 1);
	template.hasResourceProperties('AWS::SecretsManager::Secret', {
		GenerateSecretString: {
			ExcludePunctuation: true,
			PasswordLength: 64,
		},
	});
	const secretReference = {
		'Fn::Join': [
			'',
			[
				'{{resolve:secretsmanager:',
				{ Ref: 'CloudFrontOriginSecret977AA171' },
				':SecretString:::}}',
			],
		],
	};
	template.hasResourceProperties('AWS::CloudFront::Distribution', {
		DistributionConfig: {
			Origins: Match.arrayWith([
				Match.objectLike({
					OriginCustomHeaders: [
						{ HeaderName: 'X-Gu-Facia-Origin-Verify', HeaderValue: secretReference },
					],
				}),
			]),
		},
	});
	template.hasResourceProperties('AWS::ElasticLoadBalancingV2::ListenerRule', {
		Conditions: [
			{
				Field: 'http-header',
				HttpHeaderConfig: {
					HttpHeaderName: 'X-Gu-Facia-Origin-Verify',
					Values: [secretReference],
				},
			},
		],
		Actions: [{ Type: 'forward', TargetGroupArn: { Ref: 'TargetGroupFaciatool7B903AE5' } }],
	});
};

describe('The FaciaTool stack', () => {
	it('matches the CODE snapshot', () => {
		const app = new App();
		const editions = new FaciaEditions(app, 'FaciaEditions-euwest-1-CODE', {
			stack: 'cms-fronts',
			stage: 'CODE',
			env: { region: 'eu-west-1' },
			databaseInstanceClass: 'db.t4g.small',
			multiAz: false,
		});
		const stack = new FaciaTool(app, 'FaciaTool-euwest-1-CODE', {
			stack: 'cms-fronts',
			stage: 'CODE',
			env: { region: 'eu-west-1' },
			domainName: 'fronts.code.dev-gutools.co.uk',
			authDomain: 'code.dev-gutools.co.uk',
			frontPressedTable: 'front-pressed-lambda-CODE-DynamoDBTable-1CY26GZDUP0OU',
			databaseSecurityGroupId: editions.databaseSecurityGroupId,
			cloudFrontOriginPrefixListId: 'pl-4fa04526',
			instanceType: 't4g.small',
			minimumInstances: 1,
			maximumInstances: 2,
		});
		const template = Template.fromStack(stack);
		expectCloudFrontOnlyAlbIngress(template);
		expectOriginHeaderMatching(template);
		template.hasResourceProperties('AWS::ElasticLoadBalancingV2::Listener', {
			DefaultActions: [
				{
					Type: 'fixed-response',
					FixedResponseConfig: {
						StatusCode: '403',
						ContentType: 'text/plain',
						MessageBody: 'Access denied',
					},
				},
			],
		});
		expect(template.findResources('AWS::SSM::Parameter', {
			Properties: { Name: '/infosec/waf/services/CODE/facia-tool-alb-arn' },
		})).toEqual({});
		expect(template.findResources('AWS::SSM::Parameter', {
			Properties: { Name: '/CODE/cms-fronts/faciaWebAclArn' },
		})).toEqual({});
		template.hasParameter('CloudFrontWebAclArn', {
			Type: 'AWS::SSM::Parameter::Value<String>',
			Default: '/CODE/cms-fronts/faciaWebAclArn',
		});
		template.resourceCountIs('AWS::CloudFront::Distribution', 1);
		template.hasResourceProperties('AWS::CloudFront::Distribution', {
			DistributionConfig: {
				WebACLId: { Ref: 'CloudFrontWebAclArn' },
			},
		});
		expect(template.toJSON()).toMatchSnapshot();
	});

	it('matches the PROD snapshot', () => {
		const app = new App();
		const editions = new FaciaEditions(app, 'FaciaEditions-euwest-1-PROD', {
			stack: 'cms-fronts',
			stage: 'PROD',
			env: { region: 'eu-west-1' },
			databaseInstanceClass: 'db.t4g.medium',
			multiAz: true,
		});
		const stack = new FaciaTool(app, 'FaciaTool-euwest-1-PROD', {
			stack: 'cms-fronts',
			stage: 'PROD',
			env: { region: 'eu-west-1' },
			domainName: 'fronts.gutools.co.uk',
			authDomain: 'gutools.co.uk',
			frontPressedTable: 'front-pressed-lambda-PROD-DynamoDBTable-M03VC0RYBQ1W',
			databaseSecurityGroupId: editions.databaseSecurityGroupId,
			cloudFrontOriginPrefixListId: 'pl-4fa04526',
			instanceType: 't4g.medium',
			minimumInstances: 3,
			maximumInstances: 6,
		});
		const template = Template.fromStack(stack);
		expectCloudFrontOnlyAlbIngress(template);
		expectOriginHeaderMatching(template);
		template.hasResourceProperties('AWS::ElasticLoadBalancingV2::Listener', {
			DefaultActions: [{ Type: 'forward', TargetGroupArn: { Ref: 'TargetGroupFaciatool7B903AE5' } }],
		});
		expect(template.findResources('AWS::SSM::Parameter', {
			Properties: { Name: '/infosec/waf/services/PROD/facia-tool-alb-arn' },
		})).toEqual({});
		expect(
			template.findResources('AWS::SSM::Parameter', {
				Properties: { Name: '/PROD/cms-fronts/faciaWebAclArn' },
			}),
		).toEqual({});
		template.hasParameter('CloudFrontWebAclArn', {
			Type: 'AWS::SSM::Parameter::Value<String>',
			Default: '/PROD/cms-fronts/faciaWebAclArn',
		});
		template.resourceCountIs('AWS::CloudFront::Distribution', 1);
		template.hasResourceProperties('AWS::CloudFront::Distribution', {
			DistributionConfig: {
				WebACLId: { Ref: 'CloudFrontWebAclArn' },
			},
		});
		expect(template.toJSON()).toMatchSnapshot();
	});
});
