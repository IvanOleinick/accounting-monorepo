import Post from '../models/post.model.js';

function exactMatch(value) {
    return new RegExp('^' + value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$', 'i');
}

class PostRepository {
    async createPost(postData){
        const post = new Post(postData);
        return post.save();
    }

    async findPostById(id) {
        return Post.findById(id);
    }

    async deletePost(id) {
        return Post.findByIdAndDelete(id);
    }

    async addLike(id) {
        return Post.findByIdAndUpdate(id, {$inc: {likes: 1}}, {returnDocument: 'after'});
    }

    async findPostByAuthor(author) {
        return Post.find({author: exactMatch(author)});
    }

    async addComment(id, comment) {
        return Post.findByIdAndUpdate(id, {$push: {comments: comment}}, {returnDocument: 'after'});
    }

    async findPostsByTags(tags) {
        return Post.find({tags: {$in: tags.map(exactMatch)}});
    }

    async findPostsByPeriod(dateFrom, dateTo) {
        return Post.find({dateCreated: {$gte: dateFrom, $lte: dateTo}});
    }

    async updatePost(id, {title, content, tags}) {
        const fields = {};
        if (title !== undefined) fields.title = title;
        if (content !== undefined) fields.content = content;
        const update = {};
        if (Object.keys(fields).length) update.$set = fields;
        if (tags?.length) update.$push = {tags: {$each: tags, $position: 0}};
        return Post.findByIdAndUpdate(id, update, {returnDocument: 'after', runValidators: true});
    }
}

export default new PostRepository();
