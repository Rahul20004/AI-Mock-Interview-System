import mongoose from 'mongoose';

const InterviewSchema = new mongoose.Schema({
  user: {
    type: String,
    required: false
  },
  interviewType: {
    type: String,
    required: false
  },
  question: {
    type: String,
    required: true
  },
  answer: {
    type: String,
    required: true
  },
  score: {
    type: Number,
    required: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const Interview = mongoose.model('Interview', InterviewSchema);

export default Interview;
