export const INITIAL_QA_QUESTIONS = [
  {
    id: 1,
    author: 'Giorgi Maisuradze',
    avatar: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100&auto=format&fit=crop&q=80',
    timestamp: '04:15',
    timeSeconds: 255,
    question: 'Why do we place the DynamoDB state machine behind a private VPC endpoint instead of public access?',
    date: '2 hours ago',
    upvotes: 8,
    isUpvoted: false,
    replies: [
      {
        author: 'Lina Wilson (Instructor)',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
        text: 'Great observation, Giorgi! A VPC endpoint keeps all database payload traffic inside the AWS private backbone, completely eliminating exposure to the public internet and lowering egress transit costs.',
        isInstructor: true,
      },
    ],
  },
  {
    id: 2,
    author: 'Mariam Kalandadze',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&auto=format&fit=crop&q=80',
    timestamp: '08:40',
    timeSeconds: 520,
    question: 'Is it necessary to have multi-AZ failover enabled for staging environments or only for production?',
    date: 'Yesterday',
    upvotes: 4,
    isUpvoted: false,
    replies: [
      {
        author: 'Lina Wilson (Instructor)',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&auto=format&fit=crop&q=80',
        text: 'For staging you can safely use single-AZ to minimize costs, but we always mandate Multi-AZ for production workloads.',
        isInstructor: true,
      },
    ],
  },
];

export function buildDefaultCourse(activeCourse) {
  return {
    title: activeCourse?.title || 'AWS Certified Solutions Architect & Cloud Operations',
    progressPercentage: activeCourse?.progressPercentage || 45,
    sections: [
      {
        id: 'sec-1',
        title: 'Module 1: Introduction to Cloud Infrastructure',
        lessons: [
          {
            id: 'les-1',
            title: 'Welcome to AWS Cloud Fundamentals',
            durationMinutes: 15,
            lessonType: 'Video',
            isCompleted: true,
            hasQuiz: true,
          },
          {
            id: 'les-2',
            title: 'Designing Scalable VPCs and Subnets',
            durationMinutes: 25,
            lessonType: 'Video',
            isCompleted: false,
            hasQuiz: false,
          },
          {
            id: 'les-lab',
            title: 'Hands-on Lab: Configure Multi-AZ Subnets & Route Tables',
            durationMinutes: 40,
            lessonType: 'Assignment',
            isCompleted: false,
            hasQuiz: false,
          },
          {
            id: 'les-exam-1',
            title: 'Module 1 Final Examination: Cloud Infrastructure Mastery',
            durationMinutes: 20,
            lessonType: 'Quiz',
            isCompleted: false,
            hasQuiz: true,
          },
        ],
      },
      {
        id: 'sec-2',
        title: 'Module 2: Real-time Gradebook & Webhook Pipelines',
        lessons: [
          {
            id: 'les-3',
            title: 'Deploying DynamoDB for Live Student Rosters',
            durationMinutes: 30,
            lessonType: 'Video',
            isCompleted: false,
            hasQuiz: true,
          },
          {
            id: 'les-quiz',
            title: 'Module Quiz: Distributed Systems & Gradebook Architecture',
            durationMinutes: 20,
            lessonType: 'Quiz',
            isCompleted: false,
            hasQuiz: true,
          },
        ],
      },
    ],
  };
}

export const FALLBACK_QUIZ = {
  id: 'quiz-aws-1',
  title: 'Knowledge Check: Cloud Fundamentals',
  description: 'Answer these questions to test your understanding and unlock your lecture completion badge.',
  passingScorePercentage: 70,
  questions: [
    {
      id: 'q-1',
      questionText: 'Which AWS core service provides resizable, secure compute capacity in the cloud?',
      options: [
        { id: 'opt-1-1', optionText: 'Amazon S3 (Simple Storage Service)' },
        { id: 'opt-1-2', optionText: 'Amazon EC2 (Elastic Compute Cloud)' },
        { id: 'opt-1-3', optionText: 'AWS IAM Identity Center' },
        { id: 'opt-1-4', optionText: 'Amazon CloudFront' },
      ],
      correctOptionId: 'opt-1-2',
      explanation: 'Amazon EC2 provides resizable virtual server instances in AWS on-demand.',
    },
    {
      id: 'q-2',
      questionText: 'Which component enables communication between instances in your VPC and the public internet?',
      options: [
        { id: 'opt-2-1', optionText: 'Internet Gateway (IGW)' },
        { id: 'opt-2-2', optionText: 'Security Group Ingress Rule' },
        { id: 'opt-2-3', optionText: 'AWS Direct Connect Terminal' },
        { id: 'opt-2-4', optionText: 'EBS Storage Volume' },
      ],
      correctOptionId: 'opt-2-1',
      explanation: 'An Internet Gateway is horizontally scaled and redundant, connecting VPC route tables to the internet.',
    },
    {
      id: 'q-3',
      questionText: 'What is the primary architectural purpose of a Multi-AZ deployment in AWS?',
      options: [
        { id: 'opt-3-1', optionText: 'Reducing cloud billing costs by 50%' },
        { id: 'opt-3-2', optionText: 'High availability and automatic failover protection' },
        { id: 'opt-3-3', optionText: 'Compressing static assets on disk' },
        { id: 'opt-3-4', optionText: 'Deleting unused IAM policies automatically' },
      ],
      correctOptionId: 'opt-3-2',
      explanation: 'Multi-AZ architectures place synchronous replicas in separate physical data centers for seamless fault tolerance.',
    },
  ],
};

export const FALLBACK_EXAM_QUIZ = {
  id: 'quiz-aws-exam-1',
  title: 'Module 1 Final Examination: Cloud Infrastructure Mastery',
  description: 'ოფიციალური შემაჯამებელი გამოცდა მოდული 1-ისთვის. საგამოცდო მონიტორინგი აქტიურია. მე-2 მოდულზე წვდომისთვის საჭიროა მინიმუმ 70%.',
  passingScorePercentage: 70,
  questions: [
    {
      id: 'qe-1',
      questionText: 'When architecting a fault-tolerant multi-tier web application, where should your relational database replicas reside?',
      options: [
        { id: 'opt-e1-1', optionText: 'In a single public subnet for faster routing' },
        { id: 'opt-e1-2', optionText: 'Across multiple Availability Zones in private subnets' },
        { id: 'opt-e1-3', optionText: 'On edge locations outside VPC route tables' },
        { id: 'opt-e1-4', optionText: 'Inside an unencrypted S3 storage bucket' },
      ],
      correctOptionId: 'opt-e1-2',
      explanation: 'Deploying read/standby replicas in distinct Availability Zones ensures seamless failover and redundancy.',
    },
    {
      id: 'qe-2',
      questionText: 'Which security layer acts as a stateful virtual firewall controlling traffic at the EC2 instance level?',
      options: [
        { id: 'opt-e2-1', optionText: 'Security Group' },
        { id: 'opt-e2-2', optionText: 'Network Access Control List (NACL)' },
        { id: 'opt-e2-3', optionText: 'AWS Shield Standard' },
        { id: 'opt-e2-4', optionText: 'Internet Gateway Route Policy' },
      ],
      correctOptionId: 'opt-e2-1',
      explanation: 'Security Groups are stateful firewalls operating at the instance interface level, whereas Network ACLs are stateless at subnet boundaries.',
    },
    {
      id: 'qe-3',
      questionText: 'What mechanism allows an Auto Scaling Group to dynamically scale compute instances based on changing CPU utilization thresholds?',
      options: [
        { id: 'opt-e3-1', optionText: 'CloudWatch Alarms with Dynamic Target Tracking Scaling Policies' },
        { id: 'opt-e3-2', optionText: 'Manual SSH cron scripts on the bastion host' },
        { id: 'opt-e3-3', optionText: 'DNS round-robin TTL adjustments in Route 53' },
        { id: 'opt-e3-4', optionText: 'Direct Connect failover routers' },
      ],
      correctOptionId: 'opt-e3-1',
      explanation: 'Target tracking and dynamic scaling policies trigger alarms in CloudWatch to add or remove EC2 instances automatically.',
    },
  ],
};
